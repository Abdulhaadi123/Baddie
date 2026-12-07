/** The silhouettes a BADDIE bottle can take. Each product line has one; "set" is a carton with its bottles in front. */
export type BottleShape = "rollon" | "flacon" | "facet" | "column" | "set";
export type Trim = "chrome" | "gold" | "black" | "rose";

/** Everything that makes one BADDIE bottle different from another. */
export interface VialSpec {
  /** the two printed name lines, e.g. ["RED", "FLAG"] */
  name: [string, string];
  /** colour of the liquid in the glass */
  liquid: string;
  /** colour of the small print (concentration line and the BADDIE mark) */
  accent: string;
  /** colour of the name lines */
  nameColor?: string;
  /** printed under the name, e.g. "EXTRAIT DE PARFUM" */
  concentration: string;
  /** the silhouette; the roll-on when omitted */
  shape?: BottleShape;
  /** finish of the cap and collars */
  trim?: Trim;
  /** printed size line, e.g. "50 ML" */
  size?: string;
  /** for sets: the bottles inside */
  items?: VialSpec[];
}

/** The real product from the supplied photography. */
export const RED_FLAG_SPEC: VialSpec = {
  name: ["RED", "FLAG"],
  liquid: "#d6a043",
  accent: "#dd2630",
  nameColor: "#f4eee2",
  concentration: "EXTRAIT DE PARFUM",
  shape: "rollon",
};
