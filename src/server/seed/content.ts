import type { FaqRecord, PageRecord, TestimonialRecord } from "../db/schema";

const SEEDED_AT = "2026-12-01T00:00:00.000Z";
const UPDATED_LABEL = "7 December 2026";

/* ------------------------------------------------------------------------------------------------ FAQ */

type Faq = { group: string; q: string; a: string; link?: [label: string, href: string] };

/**
 * Answers use {{placeholders}} (see lib/template.ts) so the delivery fees, return window and contact details always
 * match Settings. The text is a starting point: edit it in the admin panel under Content.
 */
const FAQ: Faq[] = [
  {
    group: "Orders and payment",
    q: "How do I place an order?",
    a: "Add a fragrance to your bag, open the bag, then go to checkout. Enter your delivery details, choose how to pay and place the order. You do not need an account.",
    link: ["Go to your bag", "/cart"],
  },
  {
    group: "Orders and payment",
    q: "How can I pay?",
    a: "Cash on delivery or bank transfer. We do not take cards online yet. With cash on delivery you pay the courier when the parcel arrives and you can check it first.",
  },
  {
    group: "Orders and payment",
    q: "How does bank transfer work?",
    a: "After you place the order, the confirmation page shows our account details and your order number to use as the transfer reference. We confirm the order once the transfer reaches us, then box it.",
  },
  {
    group: "Orders and payment",
    q: "Can I change or cancel my order?",
    a: "You can cancel any time before the order is boxed, straight from the order page, free of charge. Once it is boxed, message us with your order number and we will do what we can.",
    link: ["Track an order", "/track-order"],
  },
  {
    group: "Orders and payment",
    q: "Do you offer gift wrapping?",
    a: "Yes, and it is free. Tick “This is a gift” in your bag and we pack the order in the black BADDIE carton with a ribbon and a note card. Prices are never printed on the card.",
  },
  {
    group: "Orders and payment",
    q: "How do discount codes work?",
    a: "Type the code into the discount box in your bag and press Apply. One code works per order, and the bag shows exactly what it saves before you check out.",
  },
  {
    group: "Delivery",
    q: "How long does delivery take?",
    a: "{{standardLabel}} takes {{standardEta}} across Pakistan. {{expressLabel}} takes {{expressEta}} and is offered in {{expressCities}}.",
  },
  {
    group: "Delivery",
    q: "How much does delivery cost?",
    a: "Standard delivery is {{standardFee}}, and free when your order is {{freeShippingThreshold}} or more. Express delivery is {{expressFee}}. The exact figure shows in your bag and at checkout before you pay.",
    link: ["Delivery details", "/shipping"],
  },
  {
    group: "Delivery",
    q: "How do I track my parcel?",
    a: "Open Track an order and enter your order number with the email or phone you used at checkout. If you have an account, every order is listed there with its live status.",
    link: ["Track an order", "/track-order"],
  },
  { group: "Delivery", q: "Do you deliver outside Pakistan?", a: "Not yet. For now we deliver within Pakistan only." },
  {
    group: "Returns and refunds",
    q: "What is your return policy?",
    a: "You have {{returnWindowDays}} days from delivery to return an unopened, unused fragrance in its original packaging. For hygiene, opened fragrances cannot be returned unless they are faulty.",
    link: ["Returns in full", "/returns"],
  },
  {
    group: "Returns and refunds",
    q: "What if my order arrives damaged or wrong?",
    a: "Message us within 48 hours with your order number and a photo of the parcel and the item. We will replace it or refund you, whichever you prefer.",
    link: ["Contact us", "/contact"],
  },
  {
    group: "Returns and refunds",
    q: "How do refunds work?",
    a: "Refunds go back by bank transfer once we have received and checked the returned item. We tell you the moment it is sent.",
  },
  {
    group: "About the fragrances",
    q: "What is the difference between extrait, eau de parfum and eau de toilette?",
    a: "It is the concentration of fragrance oil. Extrait de parfum is the most concentrated, so it is deeper and lasts longest. Eau de parfum sits in the middle. Eau de toilette is the lightest and freshest, made for daytime and easy reapplying.",
  },
  {
    group: "About the fragrances",
    q: "How long will a fragrance last on me?",
    a: "Each product page shows an estimated longevity and sillage. Skin, weather and how you apply it all change the result, so treat it as a guide. Rolling it on pulse points like the wrists and neck helps most.",
  },
  {
    group: "About the fragrances",
    q: "Which size should I choose?",
    a: "Roll-ons are made to travel: a pocket, a clutch, a gym bag. Sprays are for the dresser at home. If you are not sure which scent is yours, a discovery set lets you try several before you pick a full size.",
    link: ["Browse discovery sets", "/collections"],
  },
  {
    group: "About the fragrances",
    q: "How should I store my fragrance?",
    a: "Keep it in a cool, dark place with the cap on, away from sunlight, heat and steamy bathrooms. Stored well, a fragrance keeps its character for years.",
  },
  {
    group: "Your account",
    q: "Do I need an account to buy?",
    a: "No. You can check out as a guest. An account saves your addresses, keeps your order history in one place and remembers your wishlist on every device.",
    link: ["Create an account", "/register"],
  },
  {
    group: "Your account",
    q: "Where are my orders kept?",
    a: "On our server, linked to your account once you have verified your email. Sign in from any device to see them. Guests can look an order up with its number and the email or phone used at checkout.",
    link: ["Track an order", "/track-order"],
  },
];

export const seedFaq = (): FaqRecord[] =>
  FAQ.map((f, i) => ({
    id: `faq_${String(i + 1).padStart(2, "0")}`,
    group: f.group,
    q: f.q,
    a: f.a,
    linkLabel: f.link?.[0] ?? "",
    linkHref: f.link?.[1] ?? "",
    published: true,
    sortOrder: i,
    updatedAt: SEEDED_AT,
  }));

/* ------------------------------------------------------------------------------------------------ testimonials */

/**
 * SAMPLE lines. They are placeholders written to show the layout, not words from real customers, and the storefront
 * labels them as samples while `isSample` is set. Replace them with real, permissioned customer words (and real names).
 */
const TESTIMONIALS = [
  { quote: "Asked what I was wearing three times before dinner. Told them it was a warning.", city: "Karachi", scent: "Red Flag" },
  { quote: "Put it on at nine. Still there at midnight, and it had not changed its mind once.", city: "Lahore", scent: "Noir Intent" },
  { quote: "It lives in my bag now. I roll it on in the lift, on the way to the room that matters.", city: "Islamabad", scent: "Pink Flag" },
  { quote: "Bought the discovery set to decide. Ended up ordering two of the full bottles.", city: "Faisalabad", scent: "Velvet Riot" },
];

export const seedTestimonials = (): TestimonialRecord[] =>
  TESTIMONIALS.map((t, i) => ({
    id: `tst_${String(i + 1).padStart(2, "0")}`,
    quote: t.quote,
    name: "Sample customer",
    city: t.city,
    scent: t.scent,
    isSample: true,
    published: true,
    sortOrder: i,
    createdAt: SEEDED_AT,
    updatedAt: SEEDED_AT,
  }));

/* ------------------------------------------------------------------------------------------------ policy pages */

const page = (id: string, title: string, intro: string, sections: [string, string, string][]): PageRecord => ({
  id,
  title,
  intro,
  sections: sections.map(([sid, stitle, body]) => ({ id: sid, title: stitle, body })),
  updatedLabel: UPDATED_LABEL,
  sample: true,
  updatedAt: SEEDED_AT,
});

/**
 * Template policy text, written in the small markdown subset the page editor understands. It is NOT legal advice: have a
 * lawyer review it, edit it in the admin panel under Content, then switch off "template text" so the notice disappears.
 */
export const seedPages = (): PageRecord[] => [
  page("shipping", "Shipping and delivery", "Free standard delivery over {{freeShippingThreshold}}. Cash on delivery everywhere we ship.", [
    [
      "timing",
      "How long it takes",
      "Orders are confirmed and boxed {{hours}}. The delivery time counts working days from the moment the parcel leaves us, so an order confirmed on Friday evening starts moving on Saturday or Monday.\n\nPublic holidays, heavy rain and sale periods can add a day or two. If your parcel is late we tell you, rather than leaving you wondering.",
    ],
    [
      "tracking",
      "Tracking your order",
      "Every order has a number that starts with BD-. Enter it on [Track an order](/track-order) with the email or phone from checkout and you see each step: placed, confirmed, boxed, shipped, out for delivery and delivered.\n\nHave an account? Every order is listed in [your account](/account?tab=orders) automatically.",
    ],
    [
      "arrival",
      "When it arrives",
      "The courier calls the phone number on your order before delivery, so please keep it on. If nobody can receive the parcel they try again the next working day.\n\n- **Cash on delivery:** keep the exact amount ready. You can check the parcel before paying.\n- **Bank transfer:** nothing to pay at the door. We ship once the transfer has reached us.\n- **Wrong address or number:** contact us as soon as you notice and we will update it before the parcel is handed over.",
    ],
    ["outside", "Outside Pakistan", "We deliver within Pakistan only for now. When international delivery starts it will be listed here first."],
  ]),
  page("returns", "Returns and refunds", "{{returnWindowDays}} days to return an unopened fragrance, and a quick fix if something arrives wrong.", [
    [
      "window",
      "{{returnWindowDays}} days to change your mind",
      "You can return an item within **{{returnWindowDays}} days of delivery**, as long as it is unopened, unused and in its original packaging with the seal intact.\n\nFragrance is personal care, so for hygiene we cannot take back a bottle, roll-on or set that has been opened or used. The exceptions are faulty or damaged items, covered below.",
    ],
    [
      "start",
      "How to start a return",
      "1. [Message us](/contact) with your order number and what you would like to return.\n2. We reply with a return address and a short form to put in the parcel.\n3. Pack the item in its original box and send it back. Please keep the courier receipt.\n4. When it reaches us and passes a quick check, we process your refund or exchange.",
    ],
    [
      "damaged",
      "Damaged, faulty or wrong item",
      "If something arrives broken, leaking or not what you ordered, tell us within **48 hours of delivery**. Send your order number with a clear photo of the parcel and the item.\n\nWe replace it or refund it, your choice, and we cover the return courier. You do not need to keep the bottle unopened in this case.",
    ],
    [
      "refunds",
      "Refunds",
      "Refunds go back by bank transfer to the account you give us, within 5 working days of us receiving and checking the item. We tell you as soon as it is sent.\n\nThe refund covers the price of the item. Delivery fees are refunded only when the return is due to our mistake or a faulty product. Discount codes used on the order are taken into account.",
    ],
    [
      "exchanges",
      "Exchanges",
      "Want a different scent or size instead? Say so when you contact us. If it is the same price we swap it; if it costs more you pay the difference, and if it costs less we refund the difference.",
    ],
    [
      "gifts",
      "Gifts",
      "Received a BADDIE as a gift? The same rules apply. Contact us with the order number (it is on the packing slip) and we can issue the refund to the buyer or arrange an exchange for you.",
    ],
    [
      "cancel",
      "Cancelling before it ships",
      "You can cancel for free until your order is boxed, straight from [the order page](/track-order) or your account. After that, use the return steps above once it arrives.",
    ],
  ]),
  page("privacy", "Privacy policy", "What we collect, why we collect it, and the choices you have.", [
    [
      "summary",
      "The short version",
      "We ask only for what we need to deliver your order and look after you afterwards. We do not sell your details. We do not run advertising trackers on this site.",
    ],
    [
      "collect",
      "What we collect",
      "- **Order details:** your name, phone number, email, delivery and billing address, and what you ordered.\n- **Account details:** your name, email, phone, saved addresses, wishlist and a password (kept as a one-way hash, never in plain text).\n- **Messages:** what you write to us through the contact form, email or WhatsApp.\n- **Preferences:** items in your bag, recently viewed fragrances and your newsletter choice.\n\nWe never ask for card numbers. Payment is cash on delivery or bank transfer.",
    ],
    [
      "use",
      "How we use it",
      "- To confirm, pack and deliver your order, and to contact you about it.\n- To handle returns, refunds and questions.\n- To keep your account, addresses and wishlist ready for next time.\n- To send launches and offers, only if you chose to receive them. Every message has an unsubscribe link.\n- To keep the shop secure and fix problems.",
    ],
    [
      "share",
      "Who we share it with",
      "Only the people who help us deliver your order:\n\n- The courier, who needs your name, phone number and address.\n- Our bank, when you pay by transfer.\n- Hosting and email services that run the shop for us, under terms that protect your data.\n\nWe do not sell or rent personal information. We may disclose it where the law requires.",
    ],
    [
      "storage",
      "Cookies and local storage",
      "When you sign in we set one essential cookie that keeps you signed in. The site also uses your browser's local storage to remember your bag, recently viewed fragrances and display settings, and one short-lived session flag so the intro plays once. These are essential to how the shop works.\n\nThere are no advertising or cross-site tracking cookies. You can clear this data at any time in your browser settings.",
    ],
    [
      "rights",
      "Your choices",
      "You can ask to see, correct or delete the information we hold about you. Signed-in customers can edit their details and delete their account from [account settings](/account?tab=details).\n\nFor anything else, email [{{email}}](mailto:{{email}}) and we will respond within a reasonable time.",
    ],
    [
      "keep",
      "How long we keep it",
      "Order records are kept as long as needed for delivery, returns, accounting and legal duties. Marketing preferences are kept until you unsubscribe. Messages are deleted when they are no longer needed.",
    ],
    ["children", "Children", "BADDIE is for adults. The shop is not directed at children and we do not knowingly collect their information."],
    [
      "changes",
      "Changes and contact",
      "If we change this policy we update the date above. Questions? [Contact us](/contact) or email [{{email}}](mailto:{{email}}).",
    ],
  ]),
  page("terms", "Terms and conditions", "The rules of the shop, in plain language.", [
    [
      "about",
      "About these terms",
      "By browsing the site or placing an order you agree to these terms. If you do not agree, please do not use the shop. “We”, “us” and “BADDIE” mean the business that runs this store.",
    ],
    [
      "orders",
      "Orders",
      "Placing an order is an offer to buy. We accept it when we confirm it, by phone, message or email, or when we dispatch it. We may decline or cancel an order, for example when an item is out of stock, an address cannot be served or a price was shown in error. If we do, you are not charged, or you are refunded in full.\n\nYou must be 18 or over to order, and give accurate details so we can deliver.",
    ],
    [
      "prices",
      "Prices and payment",
      "All prices are in Pakistani rupees (PKR) and include applicable taxes unless stated. Delivery is shown separately at checkout; standard delivery is free over {{freeShippingThreshold}}.\n\nYou can pay by cash on delivery or bank transfer. For bank transfers we confirm and ship once the money reaches us. Discount codes have their own conditions, shown when you apply them, and one code works per order.",
    ],
    [
      "delivery",
      "Delivery",
      "Delivery times are estimates, not promises. See [Shipping](/shipping) for fees and timing. Risk passes to you when the parcel is handed over; ownership passes when we have been paid in full.",
    ],
    [
      "returns",
      "Returns and refunds",
      "You have {{returnWindowDays}} days from delivery to return unopened items, and we replace or refund damaged or wrong items. The details are in [Returns](/returns). Nothing here limits the rights you have under consumer law.",
    ],
    [
      "products",
      "Our fragrances",
      "We describe notes, longevity and sillage as honestly as we can, but scent is personal and varies with skin and conditions. A fragrance that does not last as long on you as described is not a defect.\n\nColours on screen and in renders may differ slightly from the real product. Some fragrances contain common allergens; check the box and the ingredient list before use, and stop if irritation occurs.",
    ],
    [
      "account",
      "Your account",
      "Keep your password private and tell us if you think someone else has used your account. You are responsible for activity under it. We may close accounts that are used to abuse the shop.",
    ],
    [
      "ip",
      "Our content",
      "The BADDIE name, wordmark, packaging designs, photography, renders, text and the 3D experience belong to us or our licensors. You may use them to browse and shop, but not copy or republish them without written permission.",
    ],
    [
      "liability",
      "Liability",
      "We do our best to keep the shop accurate and available, but we cannot promise it will be uninterrupted or error-free. To the extent the law allows, our liability for any order is limited to the amount you paid for it. Nothing excludes liability that cannot be excluded by law.",
    ],
    [
      "law",
      "Governing law and changes",
      "These terms are governed by the laws of Pakistan, and its courts have jurisdiction, unless consumer law in your area says otherwise.\n\nWe may update these terms; the date above shows the latest version. Questions? [Contact us](/contact).",
    ],
  ]),
];
