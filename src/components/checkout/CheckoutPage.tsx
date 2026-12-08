"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banknote, Check, ShoppingBag, TriangleAlert, Truck, Zap } from "lucide-react";
import { placeOrderAction } from "@/app/(store)/checkout/actions";
import { useCatalog } from "@/components/catalog/CatalogProvider";
import { Price } from "@/components/product/Price";
import { ProductImage } from "@/components/product/ProductImage";
import { useShopper } from "@/components/shopper/ShopperProvider";
import { TLink } from "@/components/shell/Transition";
import { EmptyState } from "@/components/ui/EmptyState";
import { CheckField, Field, Notice, SubmitButton, TextAreaField } from "@/components/ui/Form";
import { TotalsList } from "@/components/cart/Totals";
import { validateCheckout, type CheckoutPayload, type PlaceOutcome, type StockProblem } from "@/lib/commerce/checkout";
import { useCartPricing } from "@/lib/commerce/live";
import { computeTotals } from "@/lib/commerce/pricing";
import type { SavedAddress } from "@/lib/commerce/orders";
import { useStock } from "@/lib/commerce/useAddToBag";
import { deliveryOptions, paymentOptions, type DeliveryId, type PaymentMethodId } from "@/lib/store-settings";
import { cn } from "@/lib/cn";
import { formatPKR } from "@/lib/format";
import { useCartStore } from "@/store/useCartStore";
import { useUIStore } from "@/store/useUIStore";
import { AddressFields, EMPTY_ADDRESS, type AddressForm, type FormErrors } from "./AddressFields";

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

/** What the server said was wrong with the bag, in words the shopper can act on. */
function Problems({ stock, onFixStock, couponProblem, priceChanged, error }: { stock?: StockProblem[]; onFixStock: () => void; couponProblem?: boolean; priceChanged?: { total: number }; error?: string }) {
  if (!stock?.length && !couponProblem && !priceChanged && !error) return null;
  return (
    <Notice tone="error" className="flex gap-3" >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="space-y-2">
        {error && <p>{error}</p>}
        {stock && stock.length > 0 && (
          <>
            <p>Some fragrances are not available in the quantity you chose:</p>
            <ul className="list-disc pl-5">
              {stock.map((s) => (
                <li key={`${s.productId}-${s.variantId ?? ""}`}>
                  {s.name}: {s.available > 0 ? `only ${s.available} left` : "sold out"}
                </li>
              ))}
            </ul>
            <button type="button" onClick={onFixStock} className="font-semibold underline underline-offset-4">
              Update my bag
            </button>
          </>
        )}
        {couponProblem && <p>Your discount code can no longer be used, so we removed it. Check the total below and place the order again.</p>}
        {priceChanged && (
          <p>
            A price changed while you were shopping. The total is now <strong className="tnum">{formatPKR(priceChanged.total)}</strong>. Check it below and place the order again.
          </p>
        )}
      </div>
    </Notice>
  );
}

export function CheckoutPage({ saved }: { saved: SavedAddress[] }) {
  const router = useRouter();
  const profile = useShopper();
  const catalog = useCatalog();
  const { settings } = catalog;
  const stock = useStock();
  const pushToast = useUIStore((s) => s.pushToast);
  const coupon = useCartStore((s) => s.coupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const delivery = useCartStore((s) => s.delivery);
  const setDelivery = useCartStore((s) => s.setDelivery);
  const setQuantity = useCartStore((s) => s.setQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const giftWrap = useCartStore((s) => s.giftWrap);
  const giftNote = useCartStore((s) => s.giftNote);

  const deliveries = deliveryOptions(settings);
  const payments = paymentOptions(settings);

  const [email, setEmail] = useState("");
  const [ship, setShip] = useState<AddressForm>(EMPTY_ADDRESS);
  const [billingSame, setBillingSame] = useState(true);
  const [bill, setBill] = useState<AddressForm>(EMPTY_ADDRESS);
  const [payment, setPayment] = useState<PaymentMethodId>(payments[0]?.id ?? "cod");
  const [notes, setNotes] = useState("");
  const [news, setNews] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [problems, setProblems] = useState<Omit<Extract<PlaceOutcome, { ok: false }>, "ok" | "errors">>({ error: "" });
  const [savedId, setSavedId] = useState<string>("new");
  const [sending, startSending] = useTransition();
  const placed = useRef(false);
  const filled = useRef(false);

  const city = (savedId === "new" ? ship.city : saved.find((a) => a.id === savedId)?.city ?? ship.city).trim();
  const pricing = useCartPricing({ city: city || undefined });

  // signed-in shoppers start with their details and default address filled in
  useEffect(() => {
    if (!profile || filled.current) return;
    filled.current = true;
    setEmail(profile.email);
    const def = saved.find((a) => a.isDefault) ?? saved[0];
    if (def) {
      setSavedId(def.id);
      setShip({ fullName: def.fullName, phone: def.phone, line1: def.line1, line2: def.line2 ?? "", city: def.city, province: def.province, postalCode: def.postalCode ?? "" });
    } else {
      setShip((s) => ({ ...s, fullName: profile.name, phone: profile.phone }));
    }
  }, [profile, saved]);

  // the chosen method may have been switched off in Settings since the page was opened
  useEffect(() => {
    if (payments.length && !payments.some((p) => p.id === payment)) setPayment(payments[0].id);
  }, [payments, payment]);

  // express only goes to the listed cities
  useEffect(() => {
    if (delivery === "express" && !pricing.expressAvailable) setDelivery("standard");
  }, [delivery, pricing.expressAvailable, setDelivery]);

  const feeOf = (id: DeliveryId) => computeTotals(pricing.lines, { coupon, settings, delivery: id, city: city || undefined }).shipping;
  const bank = payment === "bank-transfer";
  const chosenDelivery: DeliveryId = pricing.expressAvailable && delivery === "express" ? "express" : "standard";

  const pickSaved = (id: string) => {
    setSavedId(id);
    if (id === "new") return setShip((s) => ({ ...EMPTY_ADDRESS, fullName: s.fullName || profile?.name || "", phone: s.phone || profile?.phone || "" }));
    const a = saved.find((x) => x.id === id);
    if (a) setShip({ fullName: a.fullName, phone: a.phone, line1: a.line1, line2: a.line2 ?? "", city: a.city, province: a.province, postalCode: a.postalCode ?? "" });
  };

  /** Brings the bag in line with what the shop can actually supply, after the server said some lines are short. */
  const fixStock = () => {
    for (const issue of problems.stock ?? []) {
      const key = issue.variantId ? `${issue.productId}:${issue.variantId}` : issue.productId;
      if (issue.available <= 0) removeLine(key);
      else setQuantity(key, issue.available, stock);
    }
    setProblems({ error: "" });
    router.refresh();
  };

  const focusFirstProblem = () =>
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[aria-invalid="true"]`) ?? document.getElementById("terms-field");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      el?.focus({ preventScroll: true });
    });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || placed.current) return;
    // the browser sends only the shopper's choices. Prices, stock, the code and the delivery fee are all worked out again on the server.
    const payload: CheckoutPayload = {
      lines: pricing.lines.map((l) => ({ productId: l.product.id, variantId: l.variantId, quantity: l.quantity })),
      couponCode: pricing.coupon?.code,
      email: email.trim(),
      shipping: ship,
      billingSameAsShipping: billingSame,
      billing: billingSame ? ship : bill,
      paymentMethod: payment,
      delivery: chosenDelivery,
      giftWrap,
      giftNote: giftWrap ? giftNote.trim() : "",
      notes: notes.trim(),
      newsletter: news,
      acceptedTerms: terms,
    };
    const found = validateCheckout(payload);
    setErrors(found);
    setProblems({ error: "" });
    if (Object.keys(found).length) {
      pushToast("Please check the highlighted fields.", { tone: "error" });
      focusFirstProblem();
      return;
    }

    startSending(async () => {
      const outcome = await placeOrderAction({ ...payload, expectedTotal: pricing.total }).catch(() => null);
      if (outcome?.ok) {
        placed.current = true;
        useCartStore.getState().clear();
        router.push(outcome.redirectTo);
        return;
      }
      if (!outcome) {
        setProblems({ error: "We could not reach the server, so nothing was ordered. Please check your connection and try again." });
        return;
      }
      const { errors: fieldErrors, ok: _ok, ...rest } = outcome;
      void _ok;
      if (fieldErrors && Object.keys(fieldErrors).length) {
        setErrors(fieldErrors);
        focusFirstProblem();
      }
      if (rest.couponProblem) removeCoupon();
      setProblems(rest);
      // a changed price or short stock means the page's catalogue is out of date: load the current one
      if (rest.priceChanged || rest.stock?.length || rest.couponProblem) router.refresh();
      if (!fieldErrors) window.scrollTo({ top: 0, behavior: "smooth" });
    });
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

  if (!settings.ordersOpen) {
    return (
      <div className="page-container py-12 sm:py-16">
        <EmptyState icon={<ShoppingBag strokeWidth={1.4} />} title="We are not taking orders right now" text={settings.ordersClosedMessage}>
          <TLink href="/contact" className="btn btn-solid btn-lg">
            Contact us
          </TLink>
          <TLink href="/shop" className="btn btn-ghost btn-lg">
            Keep browsing
          </TLink>
        </EmptyState>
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

  return (
    <form id="checkout-form" onSubmit={submit} noValidate className="page-container grid items-start gap-8 pb-16 pt-6 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-12 lg:pb-24">
      <div className="min-w-0 space-y-5">
        <Problems stock={problems.stock} onFixStock={fixStock} couponProblem={problems.couponProblem} priceChanged={problems.priceChanged} error={problems.error} />

        <Step n={1} title="Contact">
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
            {deliveries.map((o) => {
              const fee = feeOf(o.id);
              const off = o.id === "express" && !pricing.expressAvailable;
              return (
                <Choice key={o.id} name="delivery" checked={chosenDelivery === o.id && !off} disabled={off} onChange={() => setDelivery(o.id)} title={o.label} meta={fee === 0 ? "Free" : formatPKR(fee)}>
                  <span className="micro mt-1 flex items-center gap-2 !text-[0.88rem]">
                    {o.id === "express" ? <Zap className="h-3.5 w-3.5" aria-hidden="true" /> : <Truck className="h-3.5 w-3.5" aria-hidden="true" />}
                    {o.eta} · {off ? `Express goes to ${settings.expressCities.join(", ")}` : o.note}
                  </span>
                </Choice>
              );
            })}
          </div>
        </Step>

        <Step n={4} title="Payment" hint="You pay when the parcel arrives, or by bank transfer. We never ask for card details.">
          <div className="grid gap-3" role="radiogroup" aria-label="Payment method">
            {payments.map((m) => (
              <Choice key={m.id} name="payment" checked={payment === m.id} onChange={() => setPayment(m.id)} title={m.label} meta={m.id === "cod" ? <Banknote className="h-4 w-4" aria-hidden="true" /> : undefined}>
                <span className="micro mt-1 block !text-[0.88rem]">{m.blurb}</span>
                {payment === m.id && <span className="micro mt-2 block !text-[0.88rem] text-fg">{m.detail}</span>}
              </Choice>
            ))}
          </div>
          {bank && <p className="micro mt-4">You will see the bank account details on the next page, with your order number to use as the payment reference.</p>}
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
          <SubmitButton busy={sending} className="btn-flag w-full">
            {sending ? "Placing your order" : `Place order · ${formatPKR(pricing.total)}`}
          </SubmitButton>
          <p className="micro text-center">{payment === "cod" ? "You pay in cash when it arrives." : "You will see the transfer details on the next page."}</p>
        </div>
      </aside>
    </form>
  );
}
