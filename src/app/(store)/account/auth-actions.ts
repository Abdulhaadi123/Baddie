"use server";

import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { safeNext } from "@/lib/validation";
import { clearSessionCookie, readSessionToken, setSessionCookie } from "@/server/auth/cookies";
import { authorizeCustomer } from "@/server/auth/customer-dal";
import { revokeSessionByToken } from "@/server/auth/session";
import { getContext } from "@/server/context";
import { clientInfo } from "@/server/http";
import { loginCustomer, registerCustomer, requestCustomerPasswordReset, resendVerification, resetCustomerPasswordWithToken, verifyCustomerEmail } from "@/server/services/customers";
import { done, fail, readForm } from "@/server/web/form";

/** Every sign-in or sign-up starts from a clean slate: whatever session cookie the browser arrived with is retired first. */
async function startSession(token: string, expiresAt: string): Promise<void> {
  const ctx = await getContext();
  const previous = await readSessionToken("customer");
  if (previous) await revokeSessionByToken(ctx, previous);
  await setSessionCookie("customer", token, new Date(expiresAt));
}

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const email = text(form.email);
  const password = typeof form.password === "string" ? form.password : "";
  const missing: Record<string, string> = {};
  if (!email) missing.email = "Enter the email you signed up with.";
  if (!password) missing.password = "Enter your password.";
  if (Object.keys(missing).length) return fail("Enter your email and password.", form, missing);
  // refuse absurd input before spending any time hashing it
  if (email.length > 254 || password.length > 200) return fail("That email and password do not match.", form);

  const [ctx, info] = await Promise.all([getContext(), clientInfo()]);
  const result = await loginCustomer(ctx, { email, password, ip: info.ip, userAgent: info.userAgent });
  if (!result.ok) return fail(result.error, form);
  await startSession(result.token, result.expiresAt);
  redirect(safeNext(text(form.next)));
}

export async function registerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const password = typeof form.password === "string" ? form.password : "";
  if (text(form.terms) !== "on") return fail("Please accept the terms to continue.", form, { terms: "Please accept the terms to continue." });
  if (password.length > 200 || text(form.email).length > 254) return fail("That did not look right. Please check the details.", form);

  const [ctx, info] = await Promise.all([getContext(), clientInfo()]);
  const result = await registerCustomer(ctx, {
    name: text(form.name),
    email: text(form.email),
    phone: text(form.phone),
    password,
    newsletter: text(form.newsletter) === "on",
    ip: info.ip,
    userAgent: info.userAgent,
  });
  if (!result.ok) return fail(result.error, form, result.field ? { [result.field]: result.error } : undefined);
  await startSession(result.token, result.expiresAt);
  redirect(safeNext(text(form.next)));
}

/** Ends this browser's session on the server (not just the cookie). Other devices stay signed in. */
export async function logoutAction(): Promise<void> {
  const [token, ctx] = [await readSessionToken("customer"), await getContext()];
  if (token) await revokeSessionByToken(ctx, token);
  await clearSessionCookie("customer");
  redirect("/?signed-out=1");
}

const RESET_SENT = "If there is an account with that email, we have sent a link to choose a new password. It works for one hour. Check your spam folder too.";
/** Said while the shop cannot deliver email: true for every address, so it still does not reveal who has an account. */
const RESET_NOT_SENT = "Email sending is not set up on this shop yet, so no link could be delivered. Please send us a message from the Contact page and we will help you get back into your account.";
const VERIFY_NOT_SENT = "Email sending is not set up on this shop yet, so no link could be delivered. Please send us a message from the Contact page and we will help.";

export async function forgotPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const email = text(form.email);
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("Enter the email on your account.", form, { email: "Enter the email on your account." });
  const [ctx, info] = await Promise.all([getContext(), clientInfo()]);
  await requestCustomerPasswordReset(ctx, { email, ip: info.ip });
  // the same answer whether or not the address has an account
  return done(ctx.mailer.delivers ? RESET_SENT : RESET_NOT_SENT, { values: { email } });
}

export async function resetPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const form = readForm(formData);
  const token = text(form.token);
  const password = typeof form.password === "string" ? form.password : "";
  const again = typeof form.again === "string" ? form.again : "";
  if (password !== again) return fail("The two passwords do not match.", form, { again: "The two passwords do not match." });
  if (password.length > 200) return fail("That password is too long.", form, { password: "That password is too long." });
  const ctx = await getContext();
  const result = await resetCustomerPasswordWithToken(ctx, { token, password });
  if (!result.ok) return fail(result.error, form, result.field ? { [result.field]: result.error } : undefined);
  redirect("/login?reason=reset");
}

/** Confirms the address from the emailed link. It is a button press (a POST), so a mail scanner opening the link cannot use it up. */
export async function verifyEmailAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const token = text(readForm(formData).token);
  const ctx = await getContext();
  const result = await verifyCustomerEmail(ctx, token);
  if (!result.ok) return fail(result.error);
  return done("Your email address is confirmed.", { data: { email: result.email } });
}

export async function resendVerificationAction(): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const result = await resendVerification(auth.ctx, auth.customer.id);
  if (!result.ok) return fail(result.error);
  if (auth.customer.emailVerified) return done("Your email address is already confirmed.");
  return done(auth.ctx.mailer.delivers ? `We have sent a new link to ${auth.customer.email}.` : VERIFY_NOT_SENT);
}
