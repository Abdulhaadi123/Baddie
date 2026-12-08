import { describe, expect, it } from "vitest";
import { sameValue } from "@/lib/same-value";

describe("sameValue", () => {
  it("treats objects with the same content as equal, whatever order their keys are in", () => {
    expect(sameValue({ id: "standard", fee: 300, label: "Standard" }, { label: "Standard", id: "standard", fee: 300 })).toBe(true);
    expect(sameValue({ a: { x: 1, y: 2 }, b: [1, 2] }, { b: [1, 2], a: { y: 2, x: 1 } })).toBe(true);
  });

  it("looks inside arrays, which keep their order", () => {
    expect(sameValue([{ id: "a", qty: 1 }, { id: "b", qty: 2 }], [{ qty: 1, id: "a" }, { qty: 2, id: "b" }])).toBe(true);
    expect(sameValue([1, 2, 3], [3, 2, 1])).toBe(false);
    expect(sameValue([1, 2], [1, 2, 3])).toBe(false);
    expect(sameValue([], {})).toBe(false);
  });

  it("notices every kind of real difference", () => {
    expect(sameValue({ fee: 300 }, { fee: 301 })).toBe(false);
    expect(sameValue({ fee: 300 }, { fee: "300" })).toBe(false);
    expect(sameValue({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameValue({ a: 1, b: 2 }, { a: 1 })).toBe(false);
    expect(sameValue({ a: 1, b: 2 }, { a: 1, c: 2 })).toBe(false);
    expect(sameValue({ a: { b: true } }, { a: { b: false } })).toBe(false);
    expect(sameValue("a", "b")).toBe(false);
    expect(sameValue(1, "1")).toBe(false);
    expect(sameValue(true, 1)).toBe(false);
  });

  it("treats a property set to undefined as absent, like JSON, but null as a value", () => {
    expect(sameValue({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(sameValue({ a: 1 }, { a: 1, b: undefined })).toBe(true);
    expect(sameValue({ a: 1, b: null }, { a: 1 })).toBe(false);
    expect(sameValue(null, undefined)).toBe(false);
    expect(sameValue(null, null)).toBe(true);
    expect(sameValue(undefined, undefined)).toBe(true);
    expect(sameValue(null, {})).toBe(false);
    expect(sameValue({}, null)).toBe(false);
  });

  it("handles the number oddities the way people expect", () => {
    expect(sameValue(0, -0)).toBe(true);
    expect(sameValue(Number.NaN, Number.NaN)).toBe(true);
    expect(sameValue(Number.NaN, 0)).toBe(false);
  });

  it("compares dates by the moment they stand for", () => {
    expect(sameValue(new Date("2026-12-08T10:00:00Z"), new Date("2026-12-08T10:00:00Z"))).toBe(true);
    expect(sameValue(new Date("2026-12-08T10:00:00Z"), new Date("2026-12-08T10:00:01Z"))).toBe(false);
    expect(sameValue(new Date(0), {})).toBe(false);
  });

  it("does not change what it is given", () => {
    const a = { b: 1, a: [{ y: 1, x: 2 }] };
    const copy = structuredClone(a);
    sameValue(a, { a: [{ x: 2, y: 1 }], b: 1 });
    expect(a).toEqual(copy);
    expect(Object.keys(a)).toEqual(["b", "a"]);
  });
});
