"use client";

import { useActionState, useState } from "react";
import { LogOut, MailCheck, MailWarning, ShieldCheck, Trash2 } from "lucide-react";
import { resendVerificationAction } from "@/app/(store)/account/auth-actions";
import { changePasswordAction, deleteAccountAction, signOutOtherDevicesAction, updateProfileAction } from "@/app/(store)/account/actions";
import { logoutAction } from "@/app/(store)/account/auth-actions";
import { Field, Notice } from "@/components/ui/Form";
import type { FormState } from "@/lib/form-state";
import { MIN_CUSTOMER_PASSWORD } from "@/lib/password-rules";
import { PasswordMeter } from "./PasswordField";
import { CheckBox, PasswordField, ShopForm, SubmitBar, TextField } from "./ShopForm";

interface Customer {
  name: string;
  email: string;
  phone: string;
  newsletter: boolean;
  emailVerified: boolean;
}

/** Shown on every tab until the emailed link has been used: unconfirmed addresses do not unlock guest orders. While the shop cannot send email it says so and offers no resend. */
export function VerifyBanner({ email, delivers = true }: { email: string; delivers?: boolean }) {
  const [state, action, pending] = useActionState(resendVerificationAction, {} as FormState);
  return (
    <Notice tone="warning" className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <span className="flex items-start gap-3">
        <MailWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          <strong className="font-semibold">Confirm your email.</strong>{" "}
          {delivers ? `We sent a link to ${email}. Until you use it, orders you placed as a guest are not shown here.` : `Email sending is not set up on this shop yet, so we could not send a link to ${email}. Until it is confirmed, orders you placed as a guest are not shown here. Send us a message from the Contact page and we will help.`}
          {state.ok && state.message && <span className="mt-1 block text-ok">{state.message}</span>}
          {state.error && <span className="mt-1 block text-accent-text">{state.error}</span>}
        </span>
      </span>
      {delivers && (
        <form action={action}>
          <button type="submit" disabled={pending} className="btn btn-ghost btn-sm">
            Send it again
          </button>
        </form>
      )}
    </Notice>
  );
}

function ProfileCard({ customer }: { customer: Customer }) {
  return (
    <section className="card p-5 sm:p-8" aria-labelledby="profile-h">
      <h3 id="profile-h" className="font-display text-[1.2rem] font-bold">
        Your details
      </h3>
      <ShopForm action={updateProfileAction} className="mt-6">
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField label="Full name" name="name" autoComplete="name" defaultValue={customer.name} />
          <Field label="Email" type="email" value={customer.email} readOnly aria-readonly="true" hint={customer.emailVerified ? "Confirmed. It is your login, so it cannot be changed here." : "Not confirmed yet. It is your login, so it cannot be changed here."} />
          <TextField label="Phone" name="phone" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" defaultValue={customer.phone} />
          <div className="flex items-end sm:pb-3.5">
            <CheckBox name="newsletter" defaultChecked={customer.newsletter} label="Send me new launches and offers" />
          </div>
        </div>
        <div>
          <SubmitBar>Save details</SubmitBar>
        </div>
      </ShopForm>
    </section>
  );
}

function PasswordCard() {
  const [next, setNext] = useState("");
  return (
    <section className="card p-5 sm:p-8" aria-labelledby="pw-h">
      <h3 id="pw-h" className="font-display text-[1.2rem] font-bold">
        Change password
      </h3>
      <ShopForm action={changePasswordAction} className="mt-6 sm:max-w-md">
        <PasswordField label="Current password" name="current" autoComplete="current-password" required />
        <PasswordField label="New password" name="next" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} hint={`At least ${MIN_CUSTOMER_PASSWORD} characters.`} required />
        <PasswordMeter value={next} />
        <PasswordField label="Repeat the new password" name="again" autoComplete="new-password" required />
        <div>
          <SubmitBar>Update password</SubmitBar>
        </div>
      </ShopForm>
    </section>
  );
}

function SessionsCard() {
  const [state, action, pending] = useActionState(signOutOtherDevicesAction, {} as FormState);
  return (
    <section className="card p-5 sm:p-8" aria-labelledby="session-h">
      <h3 id="session-h" className="flex items-center gap-2.5 font-display text-[1.2rem] font-bold">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" /> Where you are logged in
      </h3>
      <p className="mt-3 max-w-[56ch] text-[0.92rem] leading-relaxed text-muted">If you used a shared or public computer, log out of every other device. This browser stays logged in.</p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <form action={action}>
          <button type="submit" disabled={pending} className="btn btn-ghost">
            Log out of other devices
          </button>
        </form>
        <form action={logoutAction}>
          <button type="submit" className="btn btn-ghost">
            <LogOut className="h-4 w-4" aria-hidden="true" /> Log out here
          </button>
        </form>
        {state.message && (
          <span role="status" className="micro">
            {state.message}
          </span>
        )}
      </div>
    </section>
  );
}

function DangerCard() {
  const [asking, setAsking] = useState(false);
  return (
    <section className="card p-5 sm:p-8" aria-labelledby="danger-h">
      <h3 id="danger-h" className="font-display text-[1.2rem] font-bold">
        Delete my account
      </h3>
      {!asking ? (
        <div className="mt-5">
          <button type="button" className="btn btn-ghost" onClick={() => setAsking(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete my account
          </button>
        </div>
      ) : (
        <div role="group" aria-label="Delete your account" className="mt-5 rounded-2xl bg-flag/[0.07] p-5">
          <p className="font-display font-bold">Delete this account?</p>
          <p className="mt-1.5 max-w-[56ch] text-[0.92rem] leading-relaxed text-muted">
            Your login, details, saved addresses and wishlist are removed for good. Orders you already placed are kept for our records and for delivery, and you can still follow them with the order number and your email.
          </p>
          <ShopForm action={deleteAccountAction} className="mt-5 sm:max-w-md">
            <PasswordField label="Your password" name="password" autoComplete="current-password" required />
            <CheckBox name="confirm" label="I understand this cannot be undone" />
            <div className="flex flex-wrap gap-2.5">
              <SubmitBar danger>Yes, delete it</SubmitBar>
              <button type="button" className="btn btn-ghost" onClick={() => setAsking(false)}>
                Keep my account
              </button>
            </div>
          </ShopForm>
        </div>
      )}
    </section>
  );
}

export function DetailsTab({ customer }: { customer: Customer }) {
  return (
    <div className="space-y-5">
      {customer.emailVerified && (
        <p className="micro flex items-center gap-2">
          <MailCheck className="h-4 w-4 text-ok" aria-hidden="true" /> {customer.email} is confirmed.
        </p>
      )}
      <ProfileCard customer={customer} />
      <PasswordCard />
      <SessionsCard />
      <DangerCard />
    </div>
  );
}
