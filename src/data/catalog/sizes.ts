import type { LineId } from "./taxonomy";
import type { VariantOption } from "./types";

export type SizedLine = Exclude<LineId, "set">;

/**
 * The sizes each product line is normally offered in, with the price step each size adds to the product's starting
 * price. The admin product form offers these as a starting point ("Use the standard sizes for this line"); every product
 * then keeps its own sizes, prices and stock.
 *
 * SAMPLE prices: the 10 ml roll-on is the real format from the photography; every other size is a placeholder.
 */
export const SIZE_OPTIONS: Record<SizedLine, Omit<VariantOption, "stock">[]> = {
  flag: [
    { id: "10ml", label: "10 ml", format: "Roll-on", ml: 10, priceDelta: 0 },
    { id: "30ml", label: "30 ml", format: "Travel spray", ml: 30, priceDelta: 4200 },
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 7200 },
  ],
  signature: [
    { id: "30ml", label: "30 ml", format: "Spray", ml: 30, priceDelta: 0 },
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 3800 },
    { id: "100ml", label: "100 ml", format: "Spray", ml: 100, priceDelta: 8400 },
  ],
  luxury: [
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 0 },
    { id: "100ml", label: "100 ml", format: "Spray", ml: 100, priceDelta: 9500 },
  ],
  toilette: [
    { id: "50ml", label: "50 ml", format: "Spray", ml: 50, priceDelta: 0 },
    { id: "100ml", label: "100 ml", format: "Spray", ml: 100, priceDelta: 2800 },
  ],
};

/** The size printed on the bottle label of each line ("" prints none). */
export const PRINT_SIZE: Record<SizedLine, string> = { flag: "", signature: "50 ML", luxury: "50 ML", toilette: "100 ML" };

export const IMAGE_ALT: Record<LineId, string> = {
  flag: "extrait de parfum roll-on in matte black with a chrome cap",
  signature: "eau de parfum in a heavy glass flacon with a black stencil label",
  luxury: "extrait de parfum in a faceted glass bottle with a gold crown",
  toilette: "eau de toilette in a tall glass column with a black stencil label",
  set: "BADDIE set in a matte black carton",
};
