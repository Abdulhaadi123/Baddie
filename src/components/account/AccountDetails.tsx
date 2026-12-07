"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Trash2 } from "lucide-react";
import { CheckField, Field, Notice, SubmitButton } from "@/components/ui/Form";
import { isPhone, normalizePhone } from "@/lib/validation";
import { MIN_PASSWORD, useAccountStore, type Profile } from "@/store/useAccountStore";
import { useUIStore } from "@/store/useUIStore";
import { PasswordField, PasswordMeter } from "./PasswordField";

function ProfileCard({ profile }: { profile: Profile }) {
  const update = useAccountStore((s) => s.updateProfile);
  const pushToast = useUIStore((s) => s.pushToast);
  const [name, setName] = useState(profile.name);
  const [phone, setPhone] = useState(profile.phone);
  const [news, setNews] = useState(profile.newsletter);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (name.trim().length < 2) err.name = "Enter your name.";
    if (phone.trim() && !isPhone(phone)) err.phone = "Enter a phone number like 0300 1234567, or leave it empty.";
    setErrors(err);
    if (Object.keys(err).length) return;
    update({ name: name.trim(), phone: phone.trim() ? normalizePhone(phone) : "", newsletter: news });
    pushToast("Details saved");
  };

  return (
    <form onSubmit={submit} noValidate className="card p-5 sm:p-8" aria-labelledby="profile-h">
      <h3 id="profile-h" className="font-display text-[1.2rem] font-bold">
        Your details
      </h3>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <Field label="Full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} />
        <Field label="Email" type="email" value={profile.email} readOnly aria-readonly="true" hint="Your email is your login, so it cannot be changed here." />
        <Field label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
        <div className="flex items-end sm:pb-3.5">
          <CheckField checked={news} onChange={(e) => setNews(e.target.checked)} label="Send me new launches and offers" />
        </div>
      </div>
      <button type="submit" className="btn btn-solid mt-7">
        Save details
      </button>
    </form>
  );
}

function PasswordCard() {
  const change = useAccountStore((s) => s.changePassword);
  const pushToast = useUIStore((s) => s.pushToast);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!current) err.current = "Enter your current password.";
    if (next.length < MIN_PASSWORD) err.next = `Use at least ${MIN_PASSWORD} characters.`;
    else if (again !== next) err.again = "The two passwords do not match.";
    setErrors(err);
    setFormError("");
    if (Object.keys(err).length) return;
    setBusy(true);
    const res = await change(current, next);
    setBusy(false);
    if (res.ok) {
      setCurrent("");
      setNext("");
      setAgain("");
      pushToast("Password changed");
    } else setFormError(res.error);
  };

  return (
    <form onSubmit={submit} noValidate className="card p-5 sm:p-8" aria-labelledby="pw-h">
      <h3 id="pw-h" className="font-display text-[1.2rem] font-bold">
        Change password
      </h3>
      <div className="mt-6 grid gap-5 sm:max-w-md">
        {formError && <Notice tone="error">{formError}</Notice>}
        <PasswordField label="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={errors.current} />
        <PasswordField label="New password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={errors.next} hint={`At least ${MIN_PASSWORD} characters.`} />
        <PasswordMeter value={next} />
        <PasswordField label="Repeat the new password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={errors.again} />
      </div>
      <SubmitButton busy={busy} className="mt-7 !h-12">
        Update password
      </SubmitButton>
    </form>
  );
}

function DangerCard() {
  const router = useRouter();
  const logout = useAccountStore((s) => s.logout);
  const deleteAccount = useAccountStore((s) => s.deleteAccount);
  const pushToast = useUIStore((s) => s.pushToast);
  const [asking, setAsking] = useState(false);
  return (
    <section className="card p-5 sm:p-8" aria-labelledby="session-h">
      <h3 id="session-h" className="font-display text-[1.2rem] font-bold">
        Session and data
      </h3>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => {
            logout();
            pushToast("You are logged out", { tone: "info" });
            router.replace("/");
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" /> Log out
        </button>
        {!asking && (
          <button type="button" className="btn btn-ghost" onClick={() => setAsking(true)}>
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete my account
          </button>
        )}
      </div>
      {asking && (
        <div role="alertdialog" aria-label="Delete your account" className="mt-6 rounded-2xl bg-flag/[0.07] p-5">
          <p className="font-display font-bold">Delete this account?</p>
          <p className="mt-1.5 max-w-[56ch] text-[0.92rem] leading-relaxed text-muted">Your login, details and saved addresses are removed from this browser. Orders you already placed stay in the tracking list so you can still follow them.</p>
          <div className="mt-4 flex flex-wrap gap-2.5">
            <button
              type="button"
              className="btn btn-flag btn-sm"
              onClick={() => {
                deleteAccount();
                pushToast("Your account was deleted", { tone: "info" });
                router.replace("/");
              }}
            >
              Yes, delete it
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(false)}>
              Keep my account
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function DetailsTab({ profile }: { profile: Profile }) {
  return (
    <div className="space-y-5">
      <ProfileCard key={profile.email} profile={profile} />
      <PasswordCard />
      <DangerCard />
    </div>
  );
}
