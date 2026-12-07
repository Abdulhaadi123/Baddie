import type { Metadata } from "next";
import { LegalLayout, type LegalSection } from "@/components/pages/LegalLayout";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { STORE } from "@/data/store";

export const metadata: Metadata = {
  title: "Returns and refunds",
  description: "How returns, exchanges and refunds work at BADDIE.",
  alternates: { canonical: "/returns" },
};

const UPDATED = "7 December 2026";

const sections: LegalSection[] = [
  {
    id: "window",
    title: `${STORE.returnWindowDays} days to change your mind`,
    body: (
      <>
        <p>
          You can return an item within <strong>{STORE.returnWindowDays} days of delivery</strong>, as long as it is unopened, unused and in its original packaging with the seal intact.
        </p>
        <p>Fragrance is personal care, so for hygiene we cannot take back a bottle, roll-on or set that has been opened or used. The exceptions are faulty or damaged items, covered below.</p>
      </>
    ),
  },
  {
    id: "start",
    title: "How to start a return",
    body: (
      <ol>
        <li>
          <TLink href="/contact">Message us</TLink> with your order number and what you would like to return.
        </li>
        <li>We reply with a return address and a short form to put in the parcel.</li>
        <li>Pack the item in its original box and send it back. Please keep the courier receipt.</li>
        <li>When it reaches us and passes a quick check, we process your refund or exchange.</li>
      </ol>
    ),
  },
  {
    id: "damaged",
    title: "Damaged, faulty or wrong item",
    body: (
      <>
        <p>
          If something arrives broken, leaking or not what you ordered, tell us within <strong>48 hours of delivery</strong>. Send your order number with a clear photo of the parcel and the item.
        </p>
        <p>We replace it or refund it, your choice, and we cover the return courier. You do not need to keep the bottle unopened in this case.</p>
      </>
    ),
  },
  {
    id: "refunds",
    title: "Refunds",
    body: (
      <>
        <p>Refunds go back by bank transfer to the account you give us, within 5 working days of us receiving and checking the item. We tell you as soon as it is sent.</p>
        <p>The refund covers the price of the item. Delivery fees are refunded only when the return is due to our mistake or a faulty product. Discount codes used on the order are taken into account.</p>
      </>
    ),
  },
  {
    id: "exchanges",
    title: "Exchanges",
    body: <p>Want a different scent or size instead? Say so when you contact us. If it is the same price we swap it; if it costs more you pay the difference, and if it costs less we refund the difference.</p>,
  },
  {
    id: "gifts",
    title: "Gifts",
    body: <p>Received a BADDIE as a gift? The same rules apply. Contact us with the order number (it is on the packing slip) and we can issue the refund to the buyer or arrange an exchange for you.</p>,
  },
  {
    id: "cancel",
    title: "Cancelling before it ships",
    body: (
      <p>
        You can cancel for free until your order is boxed, straight from <TLink href="/track-order">the order page</TLink> or your account. After that, use the return steps above once it arrives.
      </p>
    ),
  },
];

export default function ReturnsPage() {
  return (
    <>
      <PageIntro
        crumbs={[{ label: "Home", href: "/" }, { label: "Returns" }]}
        eyebrow="Peace of mind"
        title={<>Returns <em>and refunds</em></>}
        intro={`${STORE.returnWindowDays} days to return an unopened fragrance, and a quick fix if something arrives wrong.`}
      />
      <LegalLayout sections={sections} updated={UPDATED} />
    </>
  );
}
