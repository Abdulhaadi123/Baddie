"use client";

import { useActionState, useState } from "react";
import { CircleCheck, MailCheck, MailWarning } from "lucide-react";
import { forgotPasswordAction, loginAction, registerAction, resetPasswordAction, verifyEmailAction } from "@/app/(store)/account/auth-actions";
import { TLink } from "@/components/shell/Transition";
import { Notice } from "@/components/ui/Form";
import type { FormState } from "@/lib/form-state";
import { MIN_CUSTOMER_PASSWORD } from "@/lib/password-rules";
import { AuthHeading } from "./AuthHeading";
import { PasswordMeter } from "./PasswordField";
import { CheckBox, PasswordField, ShopForm, ShopFormView, SubmitBar, TextField } from "./ShopForm";

const withNext = (path: string, next: string) => (next && next !== "/account" ? `${path}?next=${encodeURIComponent(next)}` : path);

export function LoginForm({ next, email }: { next: string; email?: string }) {
  return (
    <div>
      <AuthHeading title={<>Welcome <em>back</em></>} text="Log in to see your orders, addresses and wishlist." />
      <ShopForm action={loginAction}>
        <input type="hidden" name="next" value={next} />
        <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} defaultValue={email ?? ""} required />
        <PasswordField label="Password" name="password" autoComplete="current-password" required />
        <div className="-mt-1 text-right">
          <TLink href="/forgot-password" className="text-[0.9rem] underline underline-offset-4 hover:text-flag">
            Forgot your password?
          </TLink>
        </div>
        <SubmitBar className="w-full">Log in</SubmitBar>
      </ShopForm>
      <p className="mt-7 text-center text-[0.95rem] text-muted">
        New to BADDIE?{" "}
        <TLink href={withNext("/register", next)} className="font-semibold text-fg underline underline-offset-4">
          Create an account
        </TLink>
      </p>
    </div>
  );
}

/** A new-password field with the strength meter. The server enforces the rules; the meter only nudges. */
function NewPassword({ name = "password", label = "Password" }: { name?: string; label?: string }) {
  const [value, setValue] = useState("");
  return (
    <>
      <PasswordField
        label={label}
        name={name}
        autoComplete="new-password"
        hint={`At least ${MIN_CUSTOMER_PASSWORD} characters. A few unrelated words make a strong one.`}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        required
        minLength={MIN_CUSTOMER_PASSWORD}
      />
      <PasswordMeter value={value} />
    </>
  );
}

export function RegisterForm({ next, prefill }: { next: string; prefill?: { name: string; email: string; phone: string } }) {
  return (
    <div>
      <AuthHeading title={<>Create your <em>account</em></>} text="It takes under a minute. Checkout gets quicker, and your orders stay in one place." />
      <ShopForm action={registerAction}>
        <input type="hidden" name="next" value={next} />
        <TextField label="Full name" name="name" autoComplete="name" defaultValue={prefill?.name ?? ""} required />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} defaultValue={prefill?.email ?? ""} required />
          <TextField label="Phone" name="phone" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" defaultValue={prefill?.phone ?? ""} />
        </div>
        <NewPassword />
        <div className="grid gap-3.5">
          <CheckBox name="newsletter" label="Send me new launches and offers" hint="Optional. Unsubscribe whenever you like." />
          <CheckBox
            name="terms"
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
        </div>
        <SubmitBar className="w-full">Create account</SubmitBar>
      </ShopForm>
      <p className="mt-7 text-center text-[0.95rem] text-muted">
        Already have one?{" "}
        <TLink href={withNext("/login", next)} className="font-semibold text-fg underline underline-offset-4">
          Log in
        </TLink>
      </p>
    </div>
  );
}

/** `delivers` is false while the shop cannot send email: the form then says so instead of telling the shopper to check an inbox. */
export function ForgotForm({ email, delivers = true }: { email?: string; delivers?: boolean }) {
  const [state, action, pending] = useActionState(forgotPasswordAction, {} as FormState);
  if (state.ok) {
    return (
      <div>
        <span className={delivers ? "grid h-14 w-14 place-items-center rounded-full bg-ok/15 text-ok" : "grid h-14 w-14 place-items-center rounded-full bg-fg/[0.08] text-muted"}>
          {delivers ? <MailCheck className="h-7 w-7" aria-hidden="true" /> : <MailWarning className="h-7 w-7" aria-hidden="true" />}
        </span>
        <AuthHeading title={delivers ? <>Check your <em>inbox</em></> : <>We cannot email you <em>yet</em></>} text={state.message} />
        <TLink href="/login" className="btn btn-solid btn-lg">
          Back to log in
        </TLink>
      </div>
    );
  }
  return (
    <div>
      <AuthHeading title={<>Reset your <em>password</em></>} text={delivers ? "Enter the email on your account and we will send you a link to choose a new password." : "Enter the email on your account. Email sending is not set up on this shop yet, so we will tell you what to do next."} />
      <ShopFormView state={state} action={action} pending={pending}>
        <TextField label="Email" name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" spellCheck={false} defaultValue={email ?? ""} required />
        <SubmitBar className="w-full">Send me the link</SubmitBar>
      </ShopFormView>
      <p className="mt-7 text-center text-[0.95rem] text-muted">
        Remembered it?{" "}
        <TLink href="/login" className="font-semibold text-fg underline underline-offset-4">
          Back to log in
        </TLink>
      </p>
    </div>
  );
}

export function ResetForm({ token }: { token: string }) {
  return (
    <div>
      <AuthHeading title={<>Choose a new <em>password</em></>} text="Once it is saved, every device that was logged in to your account is logged out." />
      <ShopForm action={resetPasswordAction}>
        <input type="hidden" name="token" value={token} />
        <NewPassword name="password" label="New password" />
        <PasswordField label="Repeat the new password" name="again" autoComplete="new-password" required />
        <SubmitBar className="w-full">Save new password</SubmitBar>
      </ShopForm>
    </div>
  );
}

/** The emailed link only opens this page; confirming is a button press, so a mail scanner that follows links cannot use the link up. */
export function VerifyEmailForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(verifyEmailAction, {} as FormState);
  if (state.ok) {
    return (
      <div>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-ok/15 text-ok">
          <CircleCheck className="h-7 w-7" aria-hidden="true" />
        </span>
        <AuthHeading title={<>Email <em>confirmed</em></>} text={state.data?.email ? `${state.data.email} is now confirmed. Your orders placed with it show up in your account.` : state.message} />
        <TLink href="/account" className="btn btn-solid btn-lg">
          Go to my account
        </TLink>
      </div>
    );
  }
  return (
    <div>
      <AuthHeading title={<>Confirm your <em>email</em></>} text="One tap and we know it is really you. Orders you placed as a guest with this email will appear in your account." />
      {state.error && (
        <Notice tone="error" className="mb-6">
          {state.error}
        </Notice>
      )}
      <form action={action}>
        <input type="hidden" name="token" value={token} />
        <button type="submit" disabled={pending} className="btn btn-solid btn-lg">
          {pending && <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />}
          Confirm my email
        </button>
      </form>
    </div>
  );
}
