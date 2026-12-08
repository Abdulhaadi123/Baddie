"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/lib/form-state";
import { clearSessionCookie } from "@/server/auth/cookies";
import { authorizeCustomer } from "@/server/auth/customer-dal";
import { revokeAllSessions } from "@/server/auth/session";
import { changeCustomerPassword, clearWishlist, deleteCustomerAccount, makeDefaultAddress, mergeWishlist, removeAddress, saveAddress, setWishlisted, updateProfile } from "@/server/services/customers";
import { done, fail, readForm } from "@/server/web/form";

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const secret = (v: unknown) => (typeof v === "string" ? v : "");
const byField = (field?: string, error?: string) => (field && error ? { [field]: error } : undefined);

export async function updateProfileAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const form = readForm(formData);
  const result = await updateProfile(auth.ctx, auth.customer.id, { name: text(form.name), phone: text(form.phone), newsletter: text(form.newsletter) === "on" });
  if (!result.ok) return fail(result.error, form, byField(result.field, result.error));
  refresh();
  return done("Saved.", { values: { name: result.customer.name, phone: result.customer.phone, newsletter: result.customer.newsletter ? "on" : "" } });
}

export async function changePasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const form = readForm(formData);
  const current = secret(form.current);
  const next = secret(form.next);
  if (!current) return fail("Enter your current password.", form, { current: "Enter your current password." });
  if (next !== secret(form.again)) return fail("The two new passwords do not match.", form, { again: "The two new passwords do not match." });
  if (current.length > 200 || next.length > 200) return fail("That password is too long.", form);
  const result = await changeCustomerPassword(auth.ctx, auth.customer.id, { current, next, keepSessionId: auth.sessionId });
  if (!result.ok) return fail(result.error, form, byField(result.field, result.error));
  return done("Password changed. Your other devices have been logged out.");
}

/** Logs out every other browser and phone that is signed in to this account. This one stays signed in. */
export async function signOutOtherDevicesAction(): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const count = await revokeAllSessions(auth.ctx, "customer", auth.customer.id, auth.sessionId);
  return done(count ? `Logged out of ${count} other device${count === 1 ? "" : "s"}.` : "You are not signed in anywhere else.");
}

export async function saveAddressAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const form = readForm(formData);
  const result = await saveAddress(auth.ctx, auth.customer.id, {
    id: text(form.id) || undefined,
    label: text(form.label),
    fullName: text(form.fullName),
    phone: text(form.phone),
    line1: text(form.line1),
    line2: text(form.line2),
    city: text(form.city),
    province: text(form.province),
    postalCode: text(form.postalCode),
    isDefault: text(form.isDefault) === "on",
  });
  if (!result.ok) return fail(result.error, form, byField(result.field, result.error));
  refresh();
  return done(form.id ? "Address updated." : "Address saved.", { data: { saved: "1" } });
}

export async function removeAddressAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const result = await removeAddress(auth.ctx, auth.customer.id, text(readForm(formData).id));
  if (!result.ok) return fail(result.error);
  refresh();
  return done("Address removed.");
}

export async function makeDefaultAddressAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const result = await makeDefaultAddress(auth.ctx, auth.customer.id, text(readForm(formData).id));
  if (!result.ok) return fail(result.error);
  refresh();
  return done("Default address changed.");
}

export async function deleteAccountAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return fail(auth.error);
  const form = readForm(formData);
  if (text(form.confirm) !== "on") return fail("Tick the box to confirm.", form, { confirm: "Tick the box to confirm." });
  const password = secret(form.password);
  if (!password) return fail("Enter your password to delete the account.", form, { password: "Enter your password to delete the account." });
  if (password.length > 200) return fail("That password is not correct.", form, { password: "That password is not correct." });
  const result = await deleteCustomerAccount(auth.ctx, auth.customer.id, password);
  if (!result.ok) return fail(result.error, form, byField(result.field, result.error));
  await clearSessionCookie("customer");
  redirect("/?account-deleted=1");
}

/* ---- wishlist: called from the hearts, not from a form. `null` means "not signed in, keep it on this device". ---- */

/** Adds what was hearted before signing in to the account's list and returns the combined list. */
export async function syncWishlistAction(ids: string[]): Promise<string[] | null> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return null;
  return mergeWishlist(auth.ctx, auth.customer.id, ids);
}

export async function setWishlistedAction(productId: string, wanted: boolean): Promise<string[] | null> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return null;
  return setWishlisted(auth.ctx, auth.customer.id, String(productId), wanted === true);
}

export async function clearWishlistAction(): Promise<string[] | null> {
  const auth = await authorizeCustomer();
  if (!auth.ok) return null;
  await clearWishlist(auth.ctx, auth.customer.id);
  return [];
}
