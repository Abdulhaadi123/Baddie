import type { Metadata } from "next";
import { LegalLayout, type LegalSection } from "@/components/pages/LegalLayout";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { STORE } from "@/data/store";
import { formatPKR } from "@/lib/format";

export const metadata: Metadata = {
  title: "Terms and conditions",
  description: "The terms that apply when you shop at BADDIE.",
  alternates: { canonical: "/terms" },
};

const UPDATED = "7 December 2026";

const sections: LegalSection[] = [
  {
    id: "about",
    title: "About these terms",
    body: (
      <>
        <p>By browsing the site or placing an order you agree to these terms. If you do not agree, please do not use the shop. “We”, “us” and “BADDIE” mean the business that runs this store.</p>
        <p>
          <strong>Demo notice:</strong> this site is a working demo. Orders placed here are not fulfilled, no money is taken and the details below describe how the live shop will work.
        </p>
      </>
    ),
  },
  {
    id: "orders",
    title: "Orders",
    body: (
      <>
        <p>Placing an order is an offer to buy. We accept it when we confirm it, by phone, message or email, or when we dispatch it. We may decline or cancel an order, for example when an item is out of stock, an address cannot be served or a price was shown in error. If we do, you are not charged, or you are refunded in full.</p>
        <p>You must be 18 or over to order, and give accurate details so we can deliver.</p>
      </>
    ),
  },
  {
    id: "prices",
    title: "Prices and payment",
    body: (
      <>
        <p>All prices are in Pakistani rupees (PKR) and include applicable taxes unless stated. Delivery is shown separately at checkout; standard delivery is free over {formatPKR(STORE.freeShippingThreshold)}.</p>
        <p>You can pay by cash on delivery or bank transfer. For bank transfers we confirm and ship once the money reaches us. Discount codes have their own conditions, shown when you apply them, and one code works per order.</p>
      </>
    ),
  },
  {
    id: "delivery",
    title: "Delivery",
    body: (
      <p>
        Delivery times are estimates, not promises. See <TLink href="/shipping">Shipping</TLink> for fees and timing. Risk passes to you when the parcel is handed over; ownership passes when we have been paid in full.
      </p>
    ),
  },
  {
    id: "returns",
    title: "Returns and refunds",
    body: (
      <p>
        You have {STORE.returnWindowDays} days from delivery to return unopened items, and we replace or refund damaged or wrong items. The details are in <TLink href="/returns">Returns</TLink>. Nothing here limits the rights you have under consumer law.
      </p>
    ),
  },
  {
    id: "products",
    title: "Our fragrances",
    body: (
      <>
        <p>We describe notes, longevity and sillage as honestly as we can, but scent is personal and varies with skin and conditions. A fragrance that does not last as long on you as described is not a defect.</p>
        <p>Colours on screen and in renders may differ slightly from the real product. Some fragrances contain common allergens; check the box and the ingredient list before use, and stop if irritation occurs.</p>
      </>
    ),
  },
  {
    id: "account",
    title: "Your account",
    body: <p>Keep your password private and tell us if you think someone else has used your account. You are responsible for activity under it. We may close accounts that are used to abuse the shop.</p>,
  },
  {
    id: "ip",
    title: "Our content",
    body: <p>The BADDIE name, wordmark, packaging designs, photography, renders, text and the 3D experience belong to us or our licensors. You may use them to browse and shop, but not copy or republish them without written permission.</p>,
  },
  {
    id: "liability",
    title: "Liability",
    body: <p>We do our best to keep the shop accurate and available, but we cannot promise it will be uninterrupted or error-free. To the extent the law allows, our liability for any order is limited to the amount you paid for it. Nothing excludes liability that cannot be excluded by law.</p>,
  },
  {
    id: "law",
    title: "Governing law and changes",
    body: (
      <>
        <p>These terms are governed by the laws of Pakistan, and its courts have jurisdiction, unless consumer law in your area says otherwise.</p>
        <p>
          We may update these terms; the date above shows the latest version. Questions? <TLink href="/contact">Contact us</TLink>.
        </p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <>
      <PageIntro crumbs={[{ label: "Home", href: "/" }, { label: "Terms" }]} eyebrow="Legal" title={<>Terms <em>and conditions</em></>} intro="The rules of the shop, in plain language." />
      <LegalLayout sections={sections} updated={UPDATED} />
    </>
  );
}
