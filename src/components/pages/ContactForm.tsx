"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { TLink } from "@/components/shell/Transition";
import { Field, Notice, SelectField, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { whatsappLink } from "@/lib/store-settings";
import { CONTACT_TOPICS, validateContact, type ContactInput } from "@/lib/contact";
import { useShopper } from "@/components/shopper/ShopperProvider";

/** The contact form. It posts to /api/contact, which stores the message for the shop team (admin panel → Messages). */
export function ContactForm() {
  const params = useSearchParams();
  const profile = useShopper();
  const { settings } = useCatalog();
  const [values, setValues] = useState<ContactInput>({
    name: "",
    email: "",
    phone: "",
    topic: CONTACT_TOPICS.find((t) => t.id === params.get("topic"))?.id ?? CONTACT_TOPICS[0].id,
    order: params.get("order") ?? "",
    message: "",
  });
  const [trap, setTrap] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  // a signed-in customer does not need to type their own details
  const filled = profile && !values.name && !values.email;
  const v = filled ? { ...values, name: profile.name, email: profile.email, phone: values.phone || profile.phone } : values;
  const set = (patch: Partial<ContactInput>) => setValues({ ...v, ...patch });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const err = validateContact(v);
    setErrors(err);
    setFormError("");
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      const res = await fetch("/api/contact", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...v, website: trap }) });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; errors?: Record<string, string>; error?: string } | null;
      if (res.ok && data?.ok) setSent(true);
      else if (data?.errors) setErrors(data.errors);
      else setFormError(data?.error ?? "Something went wrong. Please try again, or use one of the other ways to reach us.");
    } catch {
      setFormError("We could not reach the server. Please check your connection and try again, or use one of the other ways to reach us.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    const wa = whatsappLink(settings, `Hello BADDIE, I just used the contact form${v.order ? ` about order ${v.order}` : ""}.`);
    return (
      <div className="card p-6 sm:p-10" role="status">
        <span className="grid h-14 w-14 place-items-center rounded-full bg-ok/15 text-ok">
          <Check className="h-7 w-7" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <h2 className="display-md mt-6">Thanks, {v.name.trim().split(/\s+/)[0]}</h2>
        <p className="lead mt-3 max-w-[44ch]">
          Your message is with the team. We reply {settings.hours.toLowerCase().startsWith("mon") ? `${settings.hours}` : `during ${settings.hours}`}, to {v.email.trim()}.
        </p>
        <p className="mt-4 text-[0.95rem] text-muted">
          Need us sooner? Email{" "}
          <a className="font-semibold underline underline-offset-4" href={`mailto:${settings.email}`}>
            {settings.email}
          </a>
          {wa ? " or use WhatsApp" : ""}.
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="btn btn-solid">
              WhatsApp us
            </a>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => { setSent(false); setValues({ ...v, message: "" }); }}>
            Send another message
          </button>
          <TLink href="/shop" className="btn btn-ghost">
            Back to the shop
          </TLink>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="card p-6 sm:p-10" aria-labelledby="contact-form-h">
      <h2 id="contact-form-h" className="display-sm">
        Send us a message
      </h2>
      <p className="mt-2 text-[0.95rem] text-muted">We read every one. Add your order number if it is about an order.</p>
      <div className="mt-7 grid gap-5 sm:grid-cols-2">
        {formError && <Notice tone="error" className="sm:col-span-2">{formError}</Notice>}
        <Field label="Your name" autoComplete="name" value={v.name} onChange={(e) => set({ name: e.target.value })} error={errors.name} />
        <Field label="Email" type="email" inputMode="email" autoComplete="email" value={v.email} onChange={(e) => set({ email: e.target.value })} error={errors.email} />
        <Field label="Phone" optional type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={v.phone} onChange={(e) => set({ phone: e.target.value })} error={errors.phone} />
        <SelectField label="What is it about?" options={CONTACT_TOPICS.map((t) => ({ value: t.id, label: t.label }))} value={v.topic} onChange={(e) => set({ topic: e.target.value })} />
        <Field className="sm:col-span-2" label="Order number" optional placeholder="BD-10241" autoCapitalize="characters" value={v.order} onChange={(e) => set({ order: e.target.value })} error={errors.order} />
        <TextAreaField className="sm:col-span-2" label="Message" rows={6} maxLength={2000} value={v.message} onChange={(e) => set({ message: e.target.value })} error={errors.message} hint={`${v.message.length}/2000`} />
        {/* a field only bots fill in */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Leave this empty
            <input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} />
          </label>
        </div>
      </div>
      <SubmitButton busy={busy} className="mt-8 w-full sm:w-auto">
        Send message
      </SubmitButton>
    </form>
  );
}
