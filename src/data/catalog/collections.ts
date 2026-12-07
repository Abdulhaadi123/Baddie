import { wash } from "@/lib/color";
export interface Collection {
  id: string;
  name: string;
  blurb: string;
  /** a longer line for the collection page and menus */
  tagline: string;
  productIds: string[];
  /** the product shown on the collection's tile (its studio render) */
  cover: string;
  /** background glow of the tile */
  tint: string;
  /** pale version of the tint, for tile backgrounds */
  wash: string;
}

/** Curated groupings (sample). Product ids refer to products.ts, products-more.ts and sets.ts. */
const COLLECTION_DEFS: Omit<Collection, "wash">[] = [
  {
    id: "signature",
    name: "Signature Collection",
    tagline: "Eau de parfum, in glass with weight.",
    blurb: "Eau de parfum in a heavy glass flacon with the BADDIE stencil. The everyday luxury.",
    productIds: ["velvet-riot", "midnight-confession", "noir-intent", "cold-shoulder", "sweet-trouble"],
    cover: "velvet-riot",
    tint: "#e58aa0",
  },
  {
    id: "luxury",
    name: "Luxury Collection",
    tagline: "The deepest extraits we make.",
    blurb: "Faceted glass, a gold crown and extrait de parfum at its most concentrated.",
    productIds: ["gilded-rebel", "velvet-crown", "obsidian-reign", "pearl-menace"],
    cover: "gilded-rebel",
    tint: "#c98a2b",
  },
  {
    id: "the-flag-collection",
    name: "The Flag Collection",
    tagline: "Every colour of warning, in one pocket.",
    blurb: "The matte black roll-on extraits that started it all, one flag at a time.",
    productIds: ["red-flag", "black-flag", "white-flag", "green-flag", "yellow-flag", "pink-flag", "gold-flag", "blue-flag"],
    cover: "red-flag",
    tint: "#dd2630",
  },
  {
    id: "after-dark",
    name: "After Dark",
    tagline: "For when the lights go low.",
    blurb: "Amber, smoke, leather and spice. Everything that gets better after sunset.",
    productIds: ["red-flag", "black-flag", "gold-flag", "midnight-confession", "noir-intent", "gilded-rebel", "velvet-crown", "obsidian-reign"],
    cover: "black-flag",
    tint: "#8a4a22",
  },
  {
    id: "daylight",
    name: "Daylight",
    tagline: "Fresh, floral and bright.",
    blurb: "Citrus, green, aquatic and white florals. Made for the sun to find you.",
    productIds: ["white-flag", "green-flag", "yellow-flag", "blue-flag", "citrus-riot", "salt-air", "petal-talk", "linen-lies", "cold-shoulder"],
    cover: "citrus-riot",
    tint: "#f2d45a",
  },
  {
    id: "limited",
    name: "Limited Edition",
    tagline: "Small batches. Then gone.",
    blurb: "Limited runs of our rarest blends. When they are gone, they are gone.",
    productIds: ["gold-flag", "pearl-menace"],
    cover: "pearl-menace",
    tint: "#efe3cf",
  },
  {
    id: "gift-sets",
    name: "Gift Sets",
    tagline: "Already wrapped in black.",
    blurb: "Full and travel sizes in a BADDIE carton, ready to give (or to keep).",
    productIds: ["flag-trio", "trouble-duo", "reign-duo"],
    cover: "flag-trio",
    tint: "#dd2630",
  },
  {
    id: "discovery-sets",
    name: "Discovery Sets",
    tagline: "Find yours before you commit.",
    blurb: "Five minis per set. Wear each one for a day, then choose the keeper.",
    productIds: ["flag-discovery", "signature-discovery"],
    cover: "flag-discovery",
    tint: "#e8c26a",
  },
];

export const COLLECTIONS: Collection[] = COLLECTION_DEFS.map((c) => ({ ...c, wash: wash(c.tint, 0.78) }));
