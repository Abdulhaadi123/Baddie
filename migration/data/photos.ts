import type { PhotoSlot } from "@/lib/store-settings";

/**
 * The supplied BADDIE photography as the import knows it: the file in `migration/images/site`, its true size (next/image
 * uses the size to reserve space) and its description. The import uploads each file to the picture storage (Cloudinary on
 * the live shop) and records the result in Settings → Site photos. After that the running site never reads these files.
 */
export interface StarterPhoto {
  file: string;
  w: number;
  h: number;
  alt: string;
}

export const STARTER_PHOTOS: Record<PhotoSlot, StarterPhoto> = {
  boxesWide: {
    file: "red-flag-boxes-wide.jpg",
    w: 854,
    h: 591,
    alt: "A Red Flag roll-on beside two stacked matte black BADDIE boxes on a dark table in golden light",
  },
  boxInHands: {
    file: "box-in-hands.jpg",
    w: 854,
    h: 1280,
    alt: "Hands holding a matte black BADDIE box printed with the cream stencil wordmark",
  },
  vialInHands: {
    file: "vial-in-hands.jpg",
    w: 854,
    h: 1280,
    alt: "Close-up of the Red Flag roll-on: chrome cap, black sleeve, red extrait de parfum print",
  },
  vialAtTable: {
    file: "vial-at-table.jpg",
    w: 854,
    h: 1280,
    alt: "The Red Flag roll-on held over a café table beside a phone and sunglasses",
  },
  boxesTall: {
    file: "red-flag-boxes-tall.jpg",
    w: 854,
    h: 1280,
    alt: "The Red Flag roll-on standing beside two stacked BADDIE boxes against a sunlit wall",
  },
};

/** The storage key a starter photo is uploaded under. */
export const photoKey = (p: StarterPhoto) => `site/${p.file}`;
