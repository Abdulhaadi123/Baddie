"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CircleCheck, Info, LogOut } from "lucide-react";
import { TLink } from "@/components/shell/Transition";
import { CheckField, Field, Notice, SubmitButton } from "@/components/ui/Form";
import { isEmail, isPhone, normalizePhone, safeNext } from "@/lib/validation";
import { MIN_PASSWORD, useAccountStore, useProfile } from "@/store/useAccountStore";
import { useUIStore } from "@/store/useUIStore";
import { AuthHeading } from "./AuthShell";
import { PasswordField, PasswordMeter } from "./PasswordField";

const DemoNote = () => (
  <Notice tone="info" className="mb-7 flex gap-3">
    <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
    <span>Demo accounts are kept in this browser only. Nothing is sent to a server, and no email is delivered.</span>
  </Notice>
);

/** Shown instead of a form when someone who is already signed in lands on login or sign-up. */
function SignedIn({ next }: { next: string }) {
  const profile = useProfile();
  const logout = useAccountStore((s) => s.logout);
  const router = useRouter();
  return (
    <div>
      <AuthHeading title={<>You are <em>signed in</em></>} text={profile ? `Logged in as ${profile.email}.` : undefined} />
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-solid btn-lg" onClick={() => router.push(next)}>
          Continue
        </button>
        <button type="button" className="btn btn-ghost btn-lg" onClick={logout}>
          <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
        </button>
      </div>
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const profile = useProfile();
  const login = useAccountStore((s) => s.login);
  const pushToast = useUIStore((s) => s.pushToast);
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  if (profile && !submitting.current) return <SignedIn next={next} />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const next_: typeof errors = {};
    if (!isEmail(email)) next_.email = "Enter the email you signed up with.";
    if (!password) next_.password = "Enter your password.";
    setErrors(next_);
    setFormError("");
    if (next_.email || next_.password) return;
    setBusy(true);
    submitting.current = true;
    const res = await login(email, password);
    if (res.ok) {
      pushToast("Welcome back", { tone: "success" });
      router.replace(next);
      return;
    }
    submitting.current = false;
    setFormError(res.error);
    setBusy(false);
  };

  return (
    <div>
      <AuthHeading title={<>Welcome <em>back</em></>} text="Log in to see your orders, addresses and wishlist." />
      <DemoNote />
      <form onSubmit={submit} noValidate className="grid gap-5">
        {formError && <Notice tone="error">{formError}</Notice>}
        <Field label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        <div className="-mt-1 text-right">
          <TLink href={`/forgot-password${email ? `?email=${encodeURIComponent(email)}` : ""}`} className="text-[0.9rem] underline underline-offset-4 hover:text-flag">
            Forgot your password?
          </TLink>
        </div>
        <SubmitButton busy={busy} className="w-full">
          Log in
        </SubmitButton>
      </form>
      <p className="mt-7 text-center text-[0.95rem] text-muted">
        New to BADDIE?{" "}
        <TLink href={`/register${params.get("next") ? `?next=${encodeURIComponent(params.get("next") ?? "")}` : ""}`} className="font-semibold text-fg underline underline-offset-4">
          Create an account
        </TLink>
      </p>
    </div>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const profile = useProfile();
  const register = useAccountStore((s) => s.register);
  const pushToast = useUIStore((s) => s.pushToast);
  const [name, setName] = useState(params.get("name") ?? "");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [phone, setPhone] = useState(params.get("phone") ?? "");
  const [password, setPassword] = useState("");
  const [news, setNews] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  if (profile && !submitting.current) return <SignedIn next={next} />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (name.trim().length < 2) err.name = "Enter your name.";
    if (!isEmail(email)) err.email = "Enter a valid email, like you@example.com.";
    if (phone.trim() && !isPhone(phone)) err.phone = "Enter a phone number like 0300 1234567, or leave it empty.";
    if (password.length < MIN_PASSWORD) err.password = `Use at least ${MIN_PASSWORD} characters.`;
    if (!terms) err.terms = "Please accept the terms to continue.";
    setErrors(err);
    setFormError("");
    if (Object.keys(err).length) return;
    setBusy(true);
    submitting.current = true;
    const res = await register({ name, email, phone: phone.trim() ? normalizePhone(phone) : "", password, newsletter: news });
    if (res.ok) {
      pushToast(`Welcome to BADDIE, ${name.trim().split(/\s+/)[0]}`, { tone: "success" });
      router.replace(next);
      return;
    }
    submitting.current = false;
    setFormError(res.error);
    setBusy(false);
  };

  return (
    <div>
      <AuthHeading title={<>Create your <em>account</em></>} text="It takes under a minute. Checkout gets quicker, and your orders stay in one place." />
      <DemoNote />
      <form onSubmit={submit} noValidate className="grid gap-5">
        {formError && <Notice tone="error">{formError}</Notice>}
        <Field label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
          <Field label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
        </div>
        <PasswordField label="Password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint={`At least ${MIN_PASSWORD} characters.`} />
        <PasswordMeter value={password} />
        <div className="grid gap-3.5">
          <CheckField checked={news} onChange={(e) => setNews(e.target.checked)} label="Send me new launches and offers" hint="Optional. Unsubscribe whenever you like." />
          <div>
            <CheckField
              checked={terms}
              onChange={(e) => setTerms(e.target.checked)}
              label={
                <>
                  I agree to the{" "}
                  <TLink href="/terms" className="underline underline-offset-4">
                    terms
                  </TLink>{" "}
                  and{" "}
                  <TLink href="/privacy" className="underline underline-offset-4">
                    privacy policy
                  </TLink>
                </>
              }
            />
            {errors.terms && (
              <p role="alert" className="field-error">
                {errors.terms}
              </p>
            )}
          </div>
        </div>
        <SubmitButton busy={busy} className="w-full">
          Create account
        </SubmitButton>
      </form>
      <p className="mt-7 text-center text-[0.95rem] text-muted">
        Already have one?{" "}
        <TLink href={`/login${params.get("next") ? `?next=${encodeURIComponent(params.get("next") ?? "")}` : ""}`} className="font-semibold text-fg underline underline-offset-4">
          Log in
        </TLink>
      </p>
    </div>
  );
}

export function ForgotForm() {
  const params = useSearchParams();
  const reset = useAccountStore((s) => s.resetPassword);
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!isEmail(email)) err.email = "Enter the email on your account.";
    if (password.length < MIN_PASSWORD) err.password = `Use at least ${MIN_PASSWORD} characters.`;
    else if (again !== password) err.again = "The two passwords do not match.";
    setErrors(err);
    setFormError("");
    if (Object.keys(err).length) return;
    setBusy(true);
    const res = await reset(email, password);
    setBusy(false);
    if (res.ok) setDone(true);
    else setFormError(res.error);
  };

  if (done) {
    return (
      <div>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-ok/15 text-ok">
          <CircleCheck className="h-7 w-7" aria-hidden="true" />
        </span>
        <AuthHeading title={<>Password <em>updated</em></>} text="You can log in with your new password now." />
        <TLink href={`/login?email=${encodeURIComponent(email.trim())}`} className="btn btn-solid btn-lg">
          Go to log in
        </TLink>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading title={<>Reset your <em>password</em></>} text="Enter the email on your account and choose a new password." />
      <Notice tone="info" className="mb-7 flex gap-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Demo store: there is no email service, so you set the new password right here. A live store would email you a reset link instead.</span>
      </Notice>
      <form onSubmit={submit} noValidate className="grid gap-5">
        {formError && <Notice tone="error">{formError}</Notice>}
        <Field label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} hint={`At least ${MIN_PASSWORD} characters.`} />
        <PasswordMeter value={password} />
        <PasswordField label="Repeat the new password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={errors.again} />
        <SubmitButton busy={busy} className="w-full">
          Update password
        </SubmitButton>
      </form>
      <p className="mt-7 text-center text-[0.95rem] text-muted">
        Remembered it?{" "}
        <TLink href="/login" className="font-semibold text-fg underline underline-offset-4">
          Back to log in
        </TLink>
      </p>
    </div>
  );
}
