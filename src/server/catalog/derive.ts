import type { Concentration, FamilyId, MoodId } from "@/data/catalog/taxonomy";
import type { NotePyramid } from "@/data/catalog/types";
import type { ProductRecord } from "../db/schema";

const top = <T extends string>(lists: T[][], n: number): T[] => {
  const count = new Map<T, number>();
  lists.flat().forEach((x) => count.set(x, (count.get(x) ?? 0) + 1));
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
};

export interface SetAttributes {
  families: FamilyId[];
  moods: MoodId[];
  concentration: Concentration;
  intensity: 1 | 2 | 3 | 4 | 5;
  notes: NotePyramid;
}

/** What a set inherits from the fragrances inside it. Recomputed on every read, so a set never goes stale. */
export function deriveSetAttributes(members: Pick<ProductRecord, "families" | "moods" | "concentration" | "intensity" | "notes">[]): SetAttributes {
  const merge = (k: "top" | "heart" | "base") => [...new Set(members.flatMap((m) => m.notes[k]))].slice(0, 6);
  return {
    families: top<FamilyId>(members.map((m) => m.families), 2),
    moods: top<MoodId>(members.map((m) => m.moods), 2),
    concentration: top<Concentration>(members.map((m) => [m.concentration]), 1)[0] ?? "Extrait de Parfum",
    intensity: (members.length ? Math.max(...members.map((m) => m.intensity)) : 3) as SetAttributes["intensity"],
    notes: { top: merge("top"), heart: merge("heart"), base: merge("base") },
  };
}
