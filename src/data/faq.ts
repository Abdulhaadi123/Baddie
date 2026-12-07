import { DELIVERY_OPTIONS, EXPRESS_CITIES, STORE } from "./store";
import { formatPKR } from "@/lib/format";

export interface FaqItem {
  q: string;
  /** plain text: it is also used for the search-engine markup */
  a: string;
  link?: { label: string; href: string };
}

export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

const standard = DELIVERY_OPTIONS.find((d) => d.id === "standard");
const express = DELIVERY_OPTIONS.find((d) => d.id === "express");

/**
 * Answers are written from the store settings in data/store.ts, so they stay in step with what checkout really does.
 * Policy details are placeholders until the shop launches.
 */
export const FAQ: FaqGroup[] = [
  {
    id: "orders",
    title: "Orders and payment",
    items: [
      {
        q: "How do I place an order?",
        a: "Add a fragrance to your bag, open the bag, then go to checkout. Enter your delivery details, choose how to pay and place the order. You do not need an account.",
        link: { label: "Go to your bag", href: "/cart" },
      },
      {
        q: "How can I pay?",
        a: "Cash on delivery or bank transfer. We do not take cards online yet. With cash on delivery you pay the courier when the parcel arrives and you can check it first.",
      },
      {
        q: "How does bank transfer work?",
        a: "After you place the order, the confirmation page shows our account details and your order number to use as the transfer reference. We confirm the order once the transfer reaches us, then box it.",
      },
      {
        q: "Can I change or cancel my order?",
        a: "You can cancel any time before the order is boxed, straight from the order page, free of charge. Once it is boxed, message us with your order number and we will do what we can.",
        link: { label: "Track an order", href: "/track-order" },
      },
      {
        q: "Do you offer gift wrapping?",
        a: "Yes, and it is free. Tick “This is a gift” in your bag and we pack the order in the black BADDIE carton with a ribbon and a note card. Prices are never printed on the card.",
      },
      {
        q: "How do discount codes work?",
        a: "Type the code into the discount box in your bag and press Apply. One code works per order, and the bag shows exactly what it saves before you check out.",
      },
    ],
  },
  {
    id: "delivery",
    title: "Delivery",
    items: [
      {
        q: "How long does delivery take?",
        a: `${standard?.label ?? "Standard delivery"} takes ${standard?.eta ?? "3–5 working days"} across Pakistan. ${express?.label ?? "Express delivery"} takes ${express?.eta ?? "1–2 working days"} and is offered in ${EXPRESS_CITIES.join(", ")}.`,
      },
      {
        q: "How much does delivery cost?",
        a: `Standard delivery is ${formatPKR(standard?.fee ?? 300)}, and free when your order is ${formatPKR(STORE.freeShippingThreshold)} or more. Express delivery is ${formatPKR(express?.fee ?? 500)}. The exact figure shows in your bag and at checkout before you pay.`,
        link: { label: "Delivery details", href: "/shipping" },
      },
      {
        q: "How do I track my parcel?",
        a: "Open Track an order and enter your order number with the email or phone you used at checkout. If you have an account, every order is listed there with its live status.",
        link: { label: "Track an order", href: "/track-order" },
      },
      {
        q: "Do you deliver outside Pakistan?",
        a: "Not yet. For now we deliver within Pakistan only.",
      },
    ],
  },
  {
    id: "returns",
    title: "Returns and refunds",
    items: [
      {
        q: "What is your return policy?",
        a: `You have ${STORE.returnWindowDays} days from delivery to return an unopened, unused fragrance in its original packaging. For hygiene, opened fragrances cannot be returned unless they are faulty.`,
        link: { label: "Returns in full", href: "/returns" },
      },
      {
        q: "What if my order arrives damaged or wrong?",
        a: "Message us within 48 hours with your order number and a photo of the parcel and the item. We will replace it or refund you, whichever you prefer.",
        link: { label: "Contact us", href: "/contact" },
      },
      {
        q: "How do refunds work?",
        a: "Refunds go back by bank transfer once we have received and checked the returned item. We tell you the moment it is sent.",
      },
    ],
  },
  {
    id: "fragrance",
    title: "About the fragrances",
    items: [
      {
        q: "What is the difference between extrait, eau de parfum and eau de toilette?",
        a: "It is the concentration of fragrance oil. Extrait de parfum is the most concentrated, so it is deeper and lasts longest. Eau de parfum sits in the middle. Eau de toilette is the lightest and freshest, made for daytime and easy reapplying.",
      },
      {
        q: "How long will a fragrance last on me?",
        a: "Each product page shows an estimated longevity and sillage. Skin, weather and how you apply it all change the result, so treat it as a guide. Rolling it on pulse points like the wrists and neck helps most.",
      },
      {
        q: "Which size should I choose?",
        a: "Roll-ons are made to travel: a pocket, a clutch, a gym bag. Sprays are for the dresser at home. If you are not sure which scent is yours, a discovery set lets you try several before you pick a full size.",
        link: { label: "Browse discovery sets", href: "/collections" },
      },
      {
        q: "How should I store my fragrance?",
        a: "Keep it in a cool, dark place with the cap on, away from sunlight, heat and steamy bathrooms. Stored well, a fragrance keeps its character for years.",
      },
    ],
  },
  {
    id: "account",
    title: "Your account and this demo",
    items: [
      {
        q: "Do I need an account to buy?",
        a: "No. You can check out as a guest. An account saves your addresses, keeps your order history in one place and remembers your wishlist.",
        link: { label: "Create an account", href: "/register" },
      },
      {
        q: "Is this store live?",
        a: "Not yet. This is a working demo of the BADDIE shop: the bag, checkout, orders and accounts all behave like the real thing, but they are stored in your browser only. No payment is taken and nothing is shipped.",
      },
      {
        q: "Where are my account and orders kept?",
        a: "In this browser, on this device. Clearing your browser data removes them, and they will not appear on another device. A live store keeps them on a secure server instead.",
      },
    ],
  },
];
