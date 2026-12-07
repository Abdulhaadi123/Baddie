"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Banknote, Check, Info, ShoppingBag, Truck, Zap } from "lucide-react";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";
import { CheckField, Field, Notice, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { DELIVERY_OPTIONS, EXPRESS_CITIES, PAYMENT_METHODS, STORE, type DeliveryId, type PaymentMethodId } from "@/data/store";
import { TotalsList } from "@/components/cart/Totals";
import { useCartPricing } from "@/lib/commerce/live";
import { computeTotals } from "@/lib/commerce/pricing";
import type { Address, OrderItem } from "@/lib/commerce/orders";
import { isEmail, normalizePhone } from "@/lib/validation";
import { cn } from "@/lib/cn";
import { formatPKR } from "@/lib/format";
import { accountKey, useProfile } from "@/store/useAccountStore";
import { useCartStore } from "@/store/useCartStore";
import { useInventoryStore } from "@/store/useInventoryStore";
import { useOrdersStore } from "@/store/useOrdersStore";
import { useNewsletterStore } from "@/store/useShopperStore";
import { useUIStore } from "@/store/useUIStore";
import { AddressFields, EMPTY_ADDRESS, validateAddress, type AddressForm, type FormErrors } from "./AddressFields";

/** A numbered card: each step of checkout lives in one. */
function Step({ n, title, children, hint }: { n: number; title: string; children: React.ReactNode; hint?: string }) {
  return (
    <section className="card p-5 sm:p-8" aria-labelledby={`step-${n}`}>
      <h2 id={`step-${n}`} className="flex items-center gap-3.5 font-display text-[1.2rem] font-bold">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-fg font-display text-[0.85rem] text-bg" aria-hidden="true">
          {n}
        </span>
        {title}
      </h2>
      {hint && <p className="micro mt-2 pl-[2.875rem]">{hint}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** A radio that looks like a tile: used for delivery and payment. */
function Choice({ checked, onChange, disabled, name, title, meta, children }: { checked: boolean; onChange: () => void; disabled?: boolean; name: string; title: string; meta?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <label className={cn("relative block cursor-pointer rounded-2xl p-4 ring-1 transition-colors sm:p-5", checked ? "bg-fg/[0.04] ring-2 ring-fg" : "bg-surface ring-fg/15 hover:ring-fg/40", disabled && "cursor-not-allowed opacity-50 hover:ring-fg/15")}>
      <input type="radio" name={name} checked={checked} onChange={onChange} disabled={disabled} className="peer sr-only" />
      <span aria-hidden="true" className="absolute inset-0 rounded-2xl peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-flag" />
      <span className="flex items-start gap-3.5">
        <span aria-hidden="true" className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", checked ? "border-fg bg-fg text-bg" : "border-fg/35")}>
          {checked && <Check className="h-3 w-3" strokeWidth={3.5} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-display text-[1rem] font-bold">{title}</span>
            {meta && <span className="tnum text-[0.95rem] font-semibold">{meta}</span>}
          </span>
          {children}
        </span>
      </span>
    </label>
  );
}

export function CheckoutPage() {
  const router = useRouter();
  const profile = useProfile();
  const pushToast = useUIStore((s) => s.pushToast);
  const couponCode = useCartStore((s) => s.couponCode);
  const delivery = useCartStore((s) => s.delivery);
  const setDelivery = useCartStore((s) => s.setDelivery);
  const giftWrap = useCartStore((s) => s.giftWrap);
  const giftNote = useCartStore((s) => s.giftNote);

  const [email, setEmail] = useState("");
  const [ship, setShip] = useState<AddressForm>(EMPTY_ADDRESS);
  const [billingSame, setBillingSame] = useState(true);
  const [bill, setBill] = useState<AddressForm>(EMPTY_ADDRESS);
  const [payment, setPayment] = useState<PaymentMethodId>("cod");
  const [notes, setNotes] = useState("");
  const [news, setNews] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState<string>("new");
  const placed = useRef(false);
  const filled = useRef(false);

  const city = (savedId === "new" ? ship.city : profile?.addresses.find((a) => a.id === savedId)?.city ?? ship.city).trim();
  const pricing = useCartPricing({ city: city || undefined });

  // signed-in shoppers start with their details and default address filled in
  useEffect(() => {
    if (!profile || filled.current) return;
    filled.current = true;
    setEmail(profile.email);
    const def = profile.addresses.find((a) => a.isDefault) ?? profile.addresses[0];
    if (def) {
      setSavedId(def.id);
      setShip({ fullName: def.fullName, phone: def.phone, line1: def.line1, line2: def.line2 ?? "", city: def.city, province: def.province, postalCode: def.postalCode ?? "" });
    } else {
      setShip((s) => ({ ...s, fullName: profile.name, phone: profile.phone }));
    }
  }, [profile]);

  // express only goes to the big cities
  useEffect(() => {
    if (delivery === "express" && !pricing.expressAvailable) setDelivery("standard");
  }, [delivery, pricing.expressAvailable, setDelivery]);

  const feeOf = (id: DeliveryId) => computeTotals(pricing.lines, { couponCode, delivery: id, city: city || undefined }).shipping;
  const bank = payment === "bank-transfer";

  const pickSaved = (id: string) => {
    setSavedId(id);
    if (id === "new") return setShip((s) => ({ ...EMPTY_ADDRESS, fullName: s.fullName || profile?.name || "", phone: s.phone || profile?.phone || "" }));
    const a = profile?.addresses.find((x) => x.id === id);
    if (a) setShip({ fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2 ?? "", city: a.city, province: a.province, postalCode: a.postalCode ?? "" });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || placed.current) return;
    const next: FormErrors = { ...validateAddress(ship, "ship"), ...(billingSame ? {} : validateAddress(bill, "bill")) };
    if (!isEmail(email)) next.email = "Enter a valid email address, so we can send your confirmation.";
    if (!terms) next.terms = "Please accept the terms to place your order.";
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) {
      pushToast("Please check the highlighted fields.", { tone: "error" });
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[aria-invalid="true"]`) ?? document.getElementById("terms-field");
        el?.scrollIntoView({ behavior: "smooth", block: "center" });
        el?.focus({ preventScroll: true });
      });
      return;
    }

    setBusy(true);
    placed.current = true;
    const toAddress = (a: AddressForm): Address => ({
      fullName: a.fullName.trim(),
      phone: normalizePhone(a.phone),
      line1: a.line1.trim(),
      line2: a.line2.trim() || undefined,
      city: a.city.trim(),
      province: a.province,
      postalCode: a.postalCode.trim() || undefined,
    });
    const shipping = toAddress(ship);
    const opt = DELIVERY_OPTIONS.find((d) => d.id === (pricing.expressAvailable ? delivery : "standard")) ?? DELIVERY_OPTIONS[0];
    const items: OrderItem[] = pricing.lines.map((l) => ({ productId: l.product.id, name: l.product.name, variantLabel: l.variantLabel, unitPrice: l.unit, quantity: l.quantity }));

    // a short pause so the button's busy state is seen; there is no server to wait for
    window.setTimeout(() => {
      const order = useOrdersStore.getState().place({
        paymentMethod: payment,
        customer: { name: shipping.fullName, email: email.trim(), phone: shipping.phone },
        accountKey: profile ? accountKey(profile.email) : undefined,
        shipping,
        billing: billingSame ? shipping : toAddress(bill),
        billingSameAsShipping: billingSame,
        items,
        subtotal: pricing.subtotal,
        discount: pricing.couponDiscount,
        couponCode: pricing.coupon?.code,
        shippingFee: pricing.shipping,
        total: pricing.total,
        delivery: { id: opt.id, label: pricing.shippingLabel, eta: opt.eta },
        giftWrap: giftWrap || undefined,
        giftNote: giftWrap && giftNote.trim() ? giftNote.trim() : undefined,
        notes: notes.trim() || undefined,
      });
      for (const l of pricing.lines) useInventoryStore.getState().adjust(l.product.id, l.quantity);
      if (news) useNewsletterStore.getState().subscribe(email.trim());
      useCartStore.getState().clear();
      router.push(`/order-confirmation?order=${encodeURIComponent(order.number)}`);
    }, 650);
  };

  if (!pricing.ready) {
    return (
      <div className="page-container py-10" aria-busy="true">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="h-96 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
          <div className="h-72 animate-pulse rounded-[1.75rem] bg-fg/[0.06]" />
        </div>
      </div>
    );
  }

  if (pricing.lines.length === 0 && !placed.current) {
    return (
      <div className="page-container py-12 sm:py-16">
        <EmptyState icon={<ShoppingBag strokeWidth={1.4} />} title="Nothing to check out yet" text="Add a fragrance to your bag and come back. It will be here.">
          <TLink href="/shop" className="btn btn-solid btn-lg">
            Shop all fragrances
          </TLink>
        </EmptyState>
      </div>
    );
  }

  const saved = profile?.addresses ?? [];

  return (
    <form id="checkout-form" onSubmit={submit} noValidate className="page-container grid items-start gap-8 pb-16 pt-6 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-12 lg:pb-24">
      <div className="min-w-0 space-y-5">
        <Notice tone="info" className="flex gap-3">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            This is a demo store: no payment is taken and nothing is delivered. Your order is saved in this browser only, so you can try the whole journey.
          </span>
        </Notice>

        <Step n={1} title="Contact" hint={profile ? undefined : undefined}>
          <Field id="email" label="Email" type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} hint="Your order confirmation goes here." />
          {!profile && (
            <p className="micro mt-3">
              Have an account?{" "}
              <TLink href="/login?next=/checkout" className="font-semibold text-fg underline underline-offset-4">
                Log in
              </TLink>{" "}
              to use your saved addresses.
            </p>
          )}
        </Step>

        <Step n={2} title="Delivery address">
          {saved.length > 0 && (
            <div className="mb-6 grid gap-3" role="radiogroup" aria-label="Saved addresses">
              {saved.map((a) => (
                <Choice key={a.id} name="saved" checked={savedId === a.id} onChange={() => pickSaved(a.id)} title={a.label || a.fullName} meta={a.isDefault ? <span className="micro">Default</span> : undefined}>
                  <span className="micro mt-1 block !text-[0.88rem]">
                    {a.fullName}, {a.line1}, {a.city}
                  </span>
                </Choice>
              ))}
              <Choice name="saved" checked={savedId === "new"} onChange={() => pickSaved("new")} title="Use a different address" />
            </div>
          )}
          {(savedId === "new" || saved.length === 0) && <AddressFields value={ship} onChange={setShip} errors={errors} prefix="ship" />}
          {savedId !== "new" && saved.length > 0 && errors["ship.phone"] && <Notice tone="error">That saved address needs a valid phone number: edit it in your account.</Notice>}
        </Step>

        <Step n={3} title="Delivery method">
          <div className="grid gap-3" role="radiogroup" aria-label="Delivery method">
            {DELIVERY_OPTIONS.map((o) => {
              const fee = feeOf(o.id);
              const off = o.id === "express" && !pricing.expressAvailable;
              return (
                <Choice key={o.id} name="delivery" checked={delivery === o.id && !off} disabled={off} onChange={() => setDelivery(o.id)} title={o.label} meta={fee === 0 ? "Free" : formatPKR(fee)}>
                  <span className="micro mt-1 flex items-center gap-2 !text-[0.88rem]">
                    {o.id === "express" ? <Zap className="h-3.5 w-3.5" aria-hidden="true" /> : <Truck className="h-3.5 w-3.5" aria-hidden="true" />}
                    {o.eta} · {off ? `Express goes to ${EXPRESS_CITIES.join(", ")}` : o.note}
                  </span>
                </Choice>
              );
            })}
          </div>
        </Step>

        <Step n={4} title="Payment" hint="You pay when the parcel arrives, or by bank transfer. We never ask for card details.">
          <div className="grid gap-3" role="radiogroup" aria-label="Payment method">
            {PAYMENT_METHODS.map((m) => (
              <Choice key={m.id} name="payment" checked={payment === m.id} onChange={() => setPayment(m.id)} title={m.label} meta={m.id === "cod" ? <Banknote className="h-4 w-4" aria-hidden="true" /> : undefined}>
                <span className="micro mt-1 block !text-[0.88rem]">{m.blurb}</span>
                {payment === m.id && <span className="micro mt-2 block !text-[0.88rem] text-fg">{m.detail}</span>}
              </Choice>
            ))}
          </div>
          {bank && (
            <div className="mt-4 rounded-2xl bg-paper-deep/70 p-5 ring-1 ring-fg/5">
              <p className="eyebrow text-muted">Transfer to</p>
              <dl className="mt-3 grid gap-2 text-[0.92rem] sm:grid-cols-[8rem_1fr]">
                <dt className="text-muted">Bank</dt>
                <dd>{STORE.bank.bankName}</dd>
                <dt className="text-muted">Account title</dt>
                <dd>{STORE.bank.accountTitle}</dd>
                <dt className="text-muted">Account number</dt>
                <dd className="tnum">{STORE.bank.accountNumber}</dd>
                <dt className="text-muted">IBAN</dt>
                <dd className="tnum">{STORE.bank.iban}</dd>
              </dl>
              <p className="micro mt-3">These are placeholder details for the demo. Use your order number as the payment reference.</p>
            </div>
          )}
        </Step>

        <Step n={5} title="Billing and notes">
          <CheckField checked={billingSame} onChange={(e) => setBillingSame(e.target.checked)} label="Billing address is the same as the delivery address" />
          {!billingSame && (
            <div className="mt-6">
              <AddressFields value={bill} onChange={setBill} errors={errors} prefix="bill" autoPrefix="billing" />
            </div>
          )}
          <TextAreaField className="mt-6" id="notes" label="Order notes" optional rows={3} maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} hint="Delivery instructions, a landmark, the best time to call." />
          <CheckField className="mt-6" checked={news} onChange={(e) => setNews(e.target.checked)} label="Email me about new fragrances" hint="Optional. No more than twice a month." />
        </Step>

        <div id="terms-field" tabIndex={-1} className="outline-none">
          <CheckField
            checked={terms}
            onChange={(e) => setTerms(e.target.checked)}
            aria-invalid={!!errors.terms || undefined}
            label={
              <span>
                I have read and accept the{" "}
                <TLink href="/terms" className="font-semibold underline underline-offset-4" target="_blank">
                  terms of service
                </TLink>
                ,{" "}
                <TLink href="/returns" className="font-semibold underline underline-offset-4" target="_blank">
                  returns policy
                </TLink>{" "}
                and{" "}
                <TLink href="/privacy" className="font-semibold underline underline-offset-4" target="_blank">
                  privacy policy
                </TLink>
                .
              </span>
            }
          />
          {errors.terms && (
            <p role="alert" className="field-error mt-2">
              {errors.terms}
            </p>
          )}
        </div>
      </div>

      <aside aria-label="Order summary" className="card space-y-6 p-6 sm:p-7 lg:sticky lg:top-[calc(var(--header-h)+0.75rem)]">
        <div className="flex items-baseline justify-between">
          <h2 className="display-sm">Your order</h2>
          <TLink href="/cart" className="micro underline underline-offset-4 hover:text-fg">
            Edit bag
          </TLink>
        </div>
        <ul className="grid gap-3.5">
          {pricing.lines.map((l) => (
            <li key={l.key} className="grid grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-3.5">
              <span className="relative block aspect-[3/4] overflow-hidden rounded-xl" style={{ background: l.product.wash }}>
                <ProductImage product={l.product} sizes="64px" eager />
                <span className="tnum absolute -right-0 -top-0 grid h-5 min-w-5 place-items-center rounded-bl-lg bg-fg px-1 text-[0.7rem] font-bold text-bg">{l.quantity}</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-[0.95rem] font-bold">{l.product.name}</span>
                <span className="micro block truncate">
                  {l.product.concentration}
                  {l.variantLabel ? ` · ${l.variantLabel}` : ""}
                </span>
              </span>
              <Price price={l.total} size="sm" />
            </li>
          ))}
        </ul>
        {giftWrap && <p className="micro">Gift wrapped{giftNote.trim() ? " with your note" : ""}.</p>}
        <TotalsList pricing={pricing} />
        <div className="grid gap-3">
          <SubmitButton busy={busy} className="btn-flag w-full">
            {busy ? "Placing your order" : `Place order · ${formatPKR(pricing.total)}`}
          </SubmitButton>
          <p className="micro text-center">{payment === "cod" ? "You pay in cash when it arrives." : "You will see the transfer details on the next page."}</p>
        </div>
      </aside>
    </form>
  );
}
