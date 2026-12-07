import type { Metadata } from "next";
import { LegalLayout, type LegalSection } from "@/components/pages/LegalLayout";
import { PageIntro } from "@/components/shop/PageIntro";
import { TLink } from "@/components/shell/Transition";
import { STORE } from "@/data/store";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What BADDIE collects, why, and the choices you have.",
  alternates: { canonical: "/privacy" },
};

const UPDATED = "7 December 2026";

const sections: LegalSection[] = [
  {
    id: "summary",
    title: "The short version",
    body: (
      <>
        <p>We ask only for what we need to deliver your order and look after you afterwards. We do not sell your details. We do not run advertising trackers on this site.</p>
        <p>
          <strong>About this demo:</strong> the bag, wishlist, account and orders on this site are saved in your own browser (local storage). Nothing is sent to a server, so we cannot see it.
        </p>
      </>
    ),
  },
  {
    id: "collect",
    title: "What we collect",
    body: (
      <>
        <ul>
          <li>
            <strong>Order details:</strong> your name, phone number, email, delivery and billing address, and what you ordered.
          </li>
          <li>
            <strong>Account details:</strong> your name, email, phone, saved addresses and a password (kept as a one-way hash, never in plain text).
          </li>
          <li>
            <strong>Messages:</strong> what you write to us through the contact form, email or WhatsApp.
          </li>
          <li>
            <strong>Preferences:</strong> items in your bag and wishlist, recently viewed fragrances and your newsletter choice.
          </li>
        </ul>
        <p>We never ask for card numbers. Payment is cash on delivery or bank transfer.</p>
      </>
    ),
  },
  {
    id: "use",
    title: "How we use it",
    body: (
      <ul>
        <li>To confirm, pack and deliver your order, and to contact you about it.</li>
        <li>To handle returns, refunds and questions.</li>
        <li>To keep your account, addresses and wishlist ready for next time.</li>
        <li>To send launches and offers, only if you chose to receive them. Every message has an unsubscribe link.</li>
        <li>To keep the shop secure and fix problems.</li>
      </ul>
    ),
  },
  {
    id: "share",
    title: "Who we share it with",
    body: (
      <>
        <p>Only the people who help us deliver your order:</p>
        <ul>
          <li>The courier, who needs your name, phone number and address.</li>
          <li>Our bank, when you pay by transfer.</li>
          <li>Hosting and email services that run the shop for us, under terms that protect your data.</li>
        </ul>
        <p>We do not sell or rent personal information. We may disclose it where the law requires.</p>
      </>
    ),
  },
  {
    id: "storage",
    title: "Cookies and local storage",
    body: (
      <>
        <p>This site uses your browser&apos;s local storage to remember your bag, wishlist, account, orders and display settings, and one short-lived session flag so the intro plays once. These are essential to how the shop works.</p>
        <p>There are no advertising or cross-site tracking cookies. You can clear this data at any time in your browser settings; your bag, wishlist and demo account will be cleared with it.</p>
      </>
    ),
  },
  {
    id: "rights",
    title: "Your choices",
    body: (
      <>
        <p>You can ask to see, correct or delete the information we hold about you. Signed-in customers can edit their details and delete their account from <TLink href="/account?tab=details">account settings</TLink>.</p>
        <p>
          For anything else, email <a href={`mailto:${STORE.email}`}>{STORE.email}</a> and we will respond within a reasonable time.
        </p>
      </>
    ),
  },
  {
    id: "keep",
    title: "How long we keep it",
    body: <p>Order records are kept as long as needed for delivery, returns, accounting and legal duties. Marketing preferences are kept until you unsubscribe. Messages are deleted when they are no longer needed.</p>,
  },
  {
    id: "children",
    title: "Children",
    body: <p>BADDIE is for adults. The shop is not directed at children and we do not knowingly collect their information.</p>,
  },
  {
    id: "changes",
    title: "Changes and contact",
    body: (
      <p>
        If we change this policy we update the date above. Questions? <TLink href="/contact">Contact us</TLink> or email <a href={`mailto:${STORE.email}`}>{STORE.email}</a>.
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <>
      <PageIntro crumbs={[{ label: "Home", href: "/" }, { label: "Privacy" }]} eyebrow="Legal" title={<>Privacy <em>policy</em></>} intro="What we collect, why we collect it, and the choices you have." />
      <LegalLayout sections={sections} updated={UPDATED} />
    </>
  );
}
