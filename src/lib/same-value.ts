/**
 * Whether two stored values are the same, whatever order their object keys are in.
 *
 * Comparing `JSON.stringify(a) === JSON.stringify(b)` looks equivalent but is not safe: PostgreSQL's jsonb keeps the keys of an
 * object in its own order (shorter names first), so a record read back from the database stringifies differently from the one
 * a form has just built, even when nothing in it changed. Arrays keep their order, as they do everywhere.
 *
 * As in JSON, a property set to `undefined` counts as absent, and `null` is a value of its own.
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a === "number" && typeof b === "number") return Number.isNaN(a) && Number.isNaN(b);
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (a instanceof Date || b instanceof Date) return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => sameValue(item, b[i]));
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left).filter((k) => left[k] !== undefined);
  if (keys.length !== Object.keys(right).filter((k) => right[k] !== undefined).length) return false;
  return keys.every((k) => Object.hasOwn(right, k) && sameValue(left[k], right[k]));
}
