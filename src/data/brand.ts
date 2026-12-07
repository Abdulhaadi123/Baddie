/**
 * Brand-level content: voice, principles and social links.
 *
 * Social links are deliberately EMPTY. Paste your real profile URLs here and they appear in the footer, the menu and the
 * social section. Until then nothing links out, so the site never points visitors at a wrong account.
 */

export const BRAND = {
  name: "BADDIE",
  tagline: "Wear the warning.",
  description:
    "BADDIE is a bold extrait de parfum house. Roll-on fragrances in black matte packaging, built to be noticed: confident, a little dangerous, never apologetic. Cash on delivery across Pakistan.",
  concentration: "Extrait de Parfum",
} as const;

export interface SocialLink {
  id: "instagram" | "tiktok" | "youtube";
  label: string;
  /** leave null until the real profile exists */
  url: string | null;
  /** shown as "@handle" in the social section once known */
  handle?: string;
}

export const SOCIALS: SocialLink[] = [
  { id: "instagram", label: "Instagram", url: null },
  { id: "tiktok", label: "TikTok", url: null },
  { id: "youtube", label: "YouTube", url: null },
];

/** Curation principles: copy for the story sections. These are brand voice, not product claims. */
export const PRINCIPLES = [
  {
    n: "01",
    title: "Be the first thing they notice.",
    text: "Our extraits are concentrated on purpose. A single roll on the wrist writes the first line of every entrance.",
  },
  {
    n: "02",
    title: "Black, cream, one warning in red.",
    text: "The packaging stays quiet so the scent can be loud. Matte black, a stencilled wordmark, a flash of red where it matters.",
  },
  {
    n: "03",
    title: "Small enough to carry everywhere.",
    text: "A roll-on lives in a pocket, a clutch, a gym bag. Reapply on the way into the room that matters.",
  },
  {
    n: "04",
    title: "No apologies in the base notes.",
    text: "Amber, vanilla, smoke and spice anchor everything we make, so what you wear at seven is still there at midnight.",
  },
] as const;

export const MARQUEE_WORDS = ["Extrait de Parfum", "Roll-on", "Matte black", "Made to be noticed", "Wear the warning", "No apologies"];
