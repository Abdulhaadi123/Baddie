"use client";

import { FeaturedPicker } from "@/components/admin/FeaturedPicker";
import { PlaceholderHint } from "@/components/admin/PlaceholderHint";
import { SectionsEditor } from "@/components/admin/SectionsEditor";
import { AdminForm, CheckField, Input, Select, Submit, Textarea } from "@/components/admin/forms";
import type { PickableProduct } from "@/components/admin/ProductPicker";
import { Card } from "@/components/admin/ui";
import type { StoreSettings } from "@/lib/store-settings";
import {
  saveAnnouncementAction, saveContactAction, saveDeliveryAction, saveHomeAction, saveOperationsAction,
  saveOrderingAction, savePaymentAction, savePrinciplesAction, saveSocialsAction,
} from "./actions";

/**
 * The cards of the Settings screen. Each is its own form with its own save button, so changing the delivery fee does
 * not touch the bank details and a mistake in one card never blocks another.
 */

const pick = <T extends { id: string }>(list: T[], id: string): T | undefined => list.find((x) => x.id === id);

/* ------------------------------------------------------------------------------------------------ contact */

export function ContactCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="contact" title="Shop and contact details">
      <AdminForm action={saveContactAction}>
        <div className="adm-form-grid">
          <Input label="Shop name" name="name" defaultValue={s.name} required maxLength={40} />
          <Input label="Tagline" name="tagline" defaultValue={s.tagline} optional maxLength={60} hint="The short line in the footer and the page titles." />
        </div>
        <div className="adm-form-grid">
          <Input label="What you sell, in a few words" name="descriptor" defaultValue={s.descriptor} optional maxLength={40} hint="Shown while the site loads, e.g. Extrait de Parfum." />
        </div>
        <Textarea label="About the shop" name="description" defaultValue={s.description} optional rows={3} maxLength={400} hint="One or two sentences. Used by search engines and link previews, and at the top of the story page." />
        <div className="adm-form-grid">
          <Input label="Shop email" name="email" type="email" defaultValue={s.email} required maxLength={120} autoComplete="off" hint="Order alerts and contact-form messages go here, and customers see it as the address to write to." />
          <Input label="Phone" name="phone" type="tel" defaultValue={s.phone} optional maxLength={30} autoComplete="off" />
          <Input label="WhatsApp number" name="whatsappNumber" inputMode="tel" defaultValue={s.whatsappNumber} optional maxLength={30} autoComplete="off" placeholder="0300 1234567" hint="With or without the country code. Leave empty to hide the WhatsApp buttons." />
        </div>
        <div className="adm-form-grid">
          <Input label="Address" name="address" defaultValue={s.address} optional maxLength={200} hint="Shown in the footer and on the contact page. Leave empty for an online-only shop." />
          <Input label="Opening hours" name="hours" defaultValue={s.hours} optional maxLength={80} />
        </div>
        <Submit variant="primary">Save details</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ brand */

export function BrandCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="brand" title="Brand principles">
      <AdminForm action={savePrinciplesAction}>
        <p className="muted" style={{ margin: 0 }}>
          The short “rules” on the home page and the story page, in this order. Each is a bold line and a sentence under it. Up to six.
        </p>
        <SectionsEditor
          name="principles"
          noun="principle"
          bodyKey="text"
          initial={s.principles.map((p) => ({ title: p.title, body: p.text }))}
          headingPlaceholder="Be the first thing they notice."
          headingMax={80}
          bodyMax={300}
          bodyRows={2}
          max={6}
          formatting={false}
          ids={false}
        />
        <Submit variant="primary">Save principles</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ announcement */

export function AnnouncementCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="announcement" title="Announcement bar">
      <AdminForm action={saveAnnouncementAction}>
        <CheckField name="enabled" label="Show the bar at the top of every page" defaultChecked={s.announcement.enabled} />
        <Input label="Message" name="text" defaultValue={s.announcement.text} optional maxLength={140} placeholder="Free delivery on orders over {{freeShippingThreshold}}" hint="One short line, up to 140 characters. On a phone only the first 40 or so fit, so put the important words first." />
        <Input label="Link" name="href" defaultValue={s.announcement.href} optional maxLength={200} placeholder="/shop" hint="Where the message leads: a page on this shop (starting with /) or an https:// address. Leave empty for no link." />
        <PlaceholderHint />
        <Submit variant="primary">Save announcement</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ delivery */

function DeliveryFields({ prefix, title, option }: { prefix: "standard" | "express"; title: string; option: StoreSettings["delivery"][number] | undefined }) {
  return (
    <fieldset className="adm-fieldset adm-optionbox">
      <legend>{title}</legend>
      <CheckField name={`${prefix}Enabled`} label="Offer this at checkout" defaultChecked={option?.enabled ?? true} />
      <div className="adm-form-grid">
        <Input label="Name" name={`${prefix}Label`} defaultValue={option?.label} required maxLength={40} />
        <Input label="Delivery time" name={`${prefix}Eta`} defaultValue={option?.eta} optional maxLength={40} placeholder="3–5 working days" />
        <Input label="Fee (Rs)" name={`${prefix}Fee`} inputMode="numeric" defaultValue={String(option?.fee ?? 0)} required hint="0 for free." />
        <Input label="Short note" name={`${prefix}Note`} defaultValue={option?.note ?? ""} optional maxLength={80} placeholder="Across Pakistan" />
      </div>
    </fieldset>
  );
}

export function DeliveryCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="delivery" title="Delivery">
      <AdminForm action={saveDeliveryAction}>
        <DeliveryFields prefix="standard" title="Standard delivery" option={pick(s.delivery, "standard")} />
        <DeliveryFields prefix="express" title="Express delivery" option={pick(s.delivery, "express")} />
        <div className="adm-form-grid">
          <Input label="Free standard delivery from (Rs)" name="freeShippingThreshold" inputMode="numeric" defaultValue={String(s.freeShippingThreshold)} required hint="Orders at or above this total get free standard delivery. 0 turns it off." />
        </div>
        <Textarea label="Cities that can get express delivery" name="expressCities" defaultValue={s.expressCities.join("\n")} optional rows={5} hint="One city per line. Customers outside these cities are only offered standard delivery." />
        <Submit variant="primary">Save delivery</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ payment */

function PaymentFields({ prefix, title, option }: { prefix: "cod" | "bank"; title: string; option: StoreSettings["payment"][number] | undefined }) {
  return (
    <fieldset className="adm-fieldset adm-optionbox">
      <legend>{title}</legend>
      <CheckField name={`${prefix}Enabled`} label="Offer this at checkout" defaultChecked={option?.enabled ?? true} />
      <div className="adm-form-grid">
        <Input label="Name" name={`${prefix}Label`} defaultValue={option?.label} required maxLength={40} />
        <Input label="One-line summary" name={`${prefix}Blurb`} defaultValue={option?.blurb} optional maxLength={140} />
      </div>
      <Textarea label="Details" name={`${prefix}Detail`} defaultValue={option?.detail} optional rows={2} maxLength={300} hint="Shown once the customer picks this method." />
    </fieldset>
  );
}

export function PaymentCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="payment" title="Payment methods">
      <AdminForm action={savePaymentAction}>
        <p className="muted" style={{ margin: 0 }}>
          Orders are recorded and you mark them as paid by hand. No card payments are connected yet, so there is no gateway to set up here.
        </p>
        <PaymentFields prefix="cod" title="Cash on delivery" option={pick(s.payment, "cod")} />
        <PaymentFields prefix="bank" title="Bank transfer" option={pick(s.payment, "bank-transfer")} />
        <fieldset className="adm-fieldset adm-optionbox">
          <legend>Bank account shown to customers</legend>
          <p className="adm-hint" style={{ marginTop: 0 }}>Customers who choose bank transfer see these details on their order page and in their confirmation email. Needed while bank transfer is switched on.</p>
          <div className="adm-form-grid">
            <Input label="Bank name" name="bankName" defaultValue={s.bank.bankName} optional maxLength={60} autoComplete="off" />
            <Input label="Account title" name="accountTitle" defaultValue={s.bank.accountTitle} optional maxLength={60} autoComplete="off" />
            <Input label="Account number" name="accountNumber" defaultValue={s.bank.accountNumber} optional maxLength={60} autoComplete="off" />
            <Input label="IBAN" name="iban" defaultValue={s.bank.iban} optional maxLength={60} autoComplete="off" />
          </div>
        </fieldset>
        <Submit variant="primary">Save payment</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ ordering, returns, stock */

export function OrderingCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="ordering" title="Taking orders">
      <AdminForm action={saveOrderingAction}>
        <CheckField name="ordersOpen" label="The shop is taking orders" hint="Untick to pause new orders, for a holiday or a stock take. Browsing still works and checkout shows the message below." defaultChecked={s.ordersOpen} />
        <Textarea label="Message shown while orders are paused" name="ordersClosedMessage" defaultValue={s.ordersClosedMessage} optional rows={2} maxLength={200} />
        <PlaceholderHint />
        <Submit variant="primary">Save</Submit>
      </AdminForm>
    </Card>
  );
}

export function OperationsCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="operations" title="Returns and stock">
      <AdminForm action={saveOperationsAction}>
        <div className="adm-form-grid">
          <Input label="Return window (days)" name="returnWindowDays" inputMode="numeric" defaultValue={String(s.returnWindowDays)} required hint="Quoted on the product pages, in the FAQ and on the returns page. 0 to 90." />
          <Input label="Low-stock warning at (units)" name="lowStockThreshold" inputMode="numeric" defaultValue={String(s.lowStockThreshold)} required hint="A size with this many units or fewer is flagged as low on the dashboard and in Inventory." />
        </div>
        <Submit variant="primary">Save</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ home page */

export function HomeCard({ s, products }: { s: StoreSettings; products: PickableProduct[] }) {
  const onSale = products.filter((p) => !p.note);
  return (
    <Card id="home" title="Home page">
      <AdminForm action={saveHomeAction}>
        <Select label="Hero fragrance" name="heroProductId" defaultValue={s.heroProductId} options={onSale.map((p) => ({ value: p.id, label: p.name }))} hint="The fragrance in the big opening picture, and the default for the 3D unboxing." />
        <FeaturedPicker products={products} selected={s.homeFeaturedIds} />
        <Submit variant="primary">Save home page</Submit>
      </AdminForm>
    </Card>
  );
}

/* ------------------------------------------------------------------------------------------------ social */

export function SocialCard({ s }: { s: StoreSettings }) {
  return (
    <Card id="social" title="Social links">
      <AdminForm action={saveSocialsAction}>
        <div className="adm-form-grid">
          <Input label="Instagram" name="instagram" type="url" defaultValue={s.socials.instagram} optional maxLength={200} placeholder="https://instagram.com/yourshop" autoComplete="off" />
          <Input label="TikTok" name="tiktok" type="url" defaultValue={s.socials.tiktok} optional maxLength={200} placeholder="https://tiktok.com/@yourshop" autoComplete="off" />
          <Input label="YouTube" name="youtube" type="url" defaultValue={s.socials.youtube} optional maxLength={200} placeholder="https://youtube.com/@yourshop" autoComplete="off" />
        </div>
        <p className="adm-hint">Only addresses starting with https:// are accepted. Empty links are hidden from the footer.</p>
        <Submit variant="primary">Save links</Submit>
      </AdminForm>
    </Card>
  );
}
