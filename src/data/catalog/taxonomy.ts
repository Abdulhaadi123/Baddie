/** Olfactive families: how a fragrance smells at a glance. A product can belong to more than one. */
export const FAMILIES = [
  { id: "amber", name: "Amber & Spice", blurb: "Warm resins, spice and vanilla. Dark, rich, lingering." },
  { id: "woody", name: "Woody & Smoky", blurb: "Cedar, incense, leather. Texture and shadow." },
  { id: "floral", name: "Floral & Musk", blurb: "Petals and soft skin. Velvet, never sweet for its own sake." },
  { id: "fresh", name: "Fresh & Green", blurb: "Cut leaves, tea and herbs. Clean and bright." },
  { id: "citrus", name: "Citrus & Zest", blurb: "Sparkling peel and ginger over a golden base." },
  { id: "gourmand", name: "Sweet & Gourmand", blurb: "Vanilla, praline, fruit. Dessert with an attitude." },
  { id: "aquatic", name: "Aquatic & Mineral", blurb: "Sea salt, driftwood, cool air." },
] as const;
export type FamilyId = (typeof FAMILIES)[number]["id"];

/** How it makes you feel. Drives the discovery quiz and a shop filter. */
export const MOODS = [
  { id: "magnetic", label: "Magnetic" },
  { id: "fearless", label: "Fearless" },
  { id: "soft-power", label: "Soft power" },
  { id: "effortless", label: "Effortless" },
  { id: "electric", label: "Electric" },
  { id: "playful", label: "Playful" },
] as const;
export type MoodId = (typeof MOODS)[number]["id"];

export const SIZE_FILTERS = [
  { id: "5ml", label: "5 ml minis" },
  { id: "10ml", label: "10 ml roll-on" },
  { id: "30ml", label: "30 ml" },
  { id: "50ml", label: "50 ml" },
  { id: "100ml", label: "100 ml" },
] as const;
export type SizeFilterId = (typeof SIZE_FILTERS)[number]["id"];

/** Price filter presets (PKR), applied to the starting price (the smallest size, or the set price). */
export const PRICE_BUCKETS = [
  { id: "u4", label: "Under Rs 4,000", min: 0, max: 3999 },
  { id: "4-8", label: "Rs 4,000 – 7,999", min: 4000, max: 7999 },
  { id: "8-15", label: "Rs 8,000 – 14,999", min: 8000, max: 14999 },
  { id: "o15", label: "Rs 15,000 and over", min: 15000, max: 9_999_999 },
] as const;

export const CONCENTRATIONS = ["Extrait de Parfum", "Eau de Parfum", "Eau de Toilette"] as const;
export type Concentration = (typeof CONCENTRATIONS)[number];

/** Concentration as a shop category: short URL id, menu label and a line of guidance. */
export const CONCENTRATION_INFO = [
  { id: "extrait", name: "Extrait de Parfum" as Concentration, label: "Extrait de Parfum", short: "Extrait", blurb: "The most concentrated. A roll or two lasts the whole night." },
  { id: "edp", name: "Eau de Parfum" as Concentration, label: "Eau de Parfum", short: "EDP", blurb: "Rich and long-lasting. The everyday luxury." },
  { id: "edt", name: "Eau de Toilette" as Concentration, label: "Eau de Toilette", short: "EDT", blurb: "Lighter and brighter. Easy to wear, easy to reapply." },
] as const;
export type ConcentrationId = (typeof CONCENTRATION_INFO)[number]["id"];
export const concentrationId = (c: Concentration): ConcentrationId => CONCENTRATION_INFO.find((x) => x.name === c)!.id;

/** Who a fragrance is written for. Shown as Women's / Men's / Unisex in the shop and the menus. */
export const GENDERS = [
  { id: "women", label: "Women", title: "Women’s Perfumes", blurb: "Bold, warm and unapologetic. Florals with teeth, amber with attitude." },
  { id: "men", label: "Men", title: "Men’s Perfumes", blurb: "Smoke, leather, cedar and cold water. Presence without effort." },
  { id: "unisex", label: "Unisex", title: "Unisex Fragrances", blurb: "No rules about who wears what. Share the bottle or hide it." },
] as const;
export type Gender = (typeof GENDERS)[number]["id"];

/** What kind of product it is: a single fragrance, a gift set or a discovery set of minis. */
export const KINDS = [
  { id: "fragrance", label: "Fragrances" },
  { id: "gift-set", label: "Gift sets" },
  { id: "discovery-set", label: "Discovery sets" },
] as const;
export type ProductKind = (typeof KINDS)[number]["id"];

/** Rolling lists the shop builds from product data: best sellers, new arrivals, trending. */
export const LISTS = [
  { id: "best", label: "Best sellers", title: "Best Sellers" },
  { id: "new", label: "New arrivals", title: "New Arrivals" },
  { id: "trending", label: "Trending", title: "Trending Fragrances" },
] as const;
export type ListId = (typeof LISTS)[number]["id"];

/**
 * The product lines. A line decides the bottle (so every fragrance in it shares a silhouette, the way a real house
 * does), the sizes it is sold in and the format shown on the page.
 */
export const LINES = [
  { id: "flag", name: "The Flag Collection", bottle: "rollon", format: "Roll-on", blurb: "The pocket-sized extraits. Matte black sleeve, chrome cap, amber glass." },
  { id: "signature", name: "Signature Collection", bottle: "flacon", format: "Spray", blurb: "Eau de parfum in a heavy glass flacon with a black stencil label." },
  { id: "luxury", name: "Luxury Collection", bottle: "facet", format: "Spray", blurb: "Faceted glass, a gold crown and the deepest extraits we make." },
  { id: "toilette", name: "Daylight Toilette", bottle: "column", format: "Spray", blurb: "Eau de toilette in a tall glass column. Light, clean, repeatable." },
  { id: "set", name: "Sets", bottle: "set", format: "Set", blurb: "Gift sets and discovery sets in the BADDIE carton." },
] as const;
export type LineId = (typeof LINES)[number]["id"];
export type BottleKind = (typeof LINES)[number]["bottle"];

export const INTENSITY_LABEL = ["", "Whisper", "Soft", "Present", "Bold", "Unmissable"] as const;
