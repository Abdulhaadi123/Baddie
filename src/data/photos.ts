/** The supplied BADDIE photography. Keep intrinsic sizes accurate: next/image uses them to reserve space. */
export interface Photo {
  src: string;
  w: number;
  h: number;
  alt: string;
}

export const PHOTOS = {
  boxesWide: {
    src: "/images/red-flag-boxes-wide.jpg",
    w: 854,
    h: 591,
    alt: "A Red Flag roll-on beside two stacked matte black BADDIE boxes on a dark table in golden light",
  },
  boxInHands: {
    src: "/images/box-in-hands.jpg",
    w: 854,
    h: 1280,
    alt: "Hands holding a matte black BADDIE box printed with the cream stencil wordmark",
  },
  vialInHands: {
    src: "/images/vial-in-hands.jpg",
    w: 854,
    h: 1280,
    alt: "Close-up of the Red Flag roll-on: chrome cap, black sleeve, red extrait de parfum print",
  },
  vialAtTable: {
    src: "/images/vial-at-table.jpg",
    w: 854,
    h: 1280,
    alt: "The Red Flag roll-on held over a café table beside a phone and sunglasses",
  },
  boxesTall: {
    src: "/images/red-flag-boxes-tall.jpg",
    w: 854,
    h: 1280,
    alt: "The Red Flag roll-on standing beside two stacked BADDIE boxes against a sunlit wall",
  },
} satisfies Record<string, Photo>;
