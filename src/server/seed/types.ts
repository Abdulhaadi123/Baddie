import type { Concentration, FamilyId, Gender, LineId, MoodId } from "@/data/catalog/taxonomy";
import type { NotePyramid, ProductImage, SetItem } from "@/data/catalog/types";

/** The compact authoring format in products.ts. */
export interface ProductDef {
  id: string;
  name: string;
  tag: string;
  gender: Gender;
  line: LineId;
  /** finish of the cap and collars on the bottle */
  trim?: "chrome" | "gold" | "black" | "rose";
  /** trending right now (sample flag) */
  trending?: boolean;
  families: FamilyId[];
  moods: MoodId[];
  conc?: Concentration;
  intensity: 1 | 2 | 3 | 4 | 5;
  longevity: string;
  sillage: string;
  notes: NotePyramid;
  price: number;
  sale?: number;
  stock?: number;
  pop?: number;
  /** days since it went on sale */
  days?: number;
  limited?: boolean;
  liquid: string;
  accent: string;
  nameColor?: string;
  desc: string;
  story: string;
  wear: string[];
  /** real photographs of this product, if any */
  photos?: ProductImage[];
}

/** A gift set or discovery set: a bundle of fragrances sold as one product. */
export interface SetDef {
  id: string;
  name: string;
  tag: string;
  kind: "gift-set" | "discovery-set";
  gender: Gender;
  contains: SetItem[];
  /** PKR for the whole set */
  price: number;
  sale?: number;
  stock?: number;
  pop?: number;
  days?: number;
  trending?: boolean;
  limited?: boolean;
  accent: string;
  desc: string;
  story: string;
  wear: string[];
}
