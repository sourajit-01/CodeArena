import { describe, expect, it } from "vitest";
import { countPairs } from "./demo";
describe("landing algorithm", () => {
  it("counts disjoint and repeated readings", () =>
    expect(countPairs("5 6 1 5 3 3 7")).toBe(2));
  it("counts every distinct index pair", () =>
    expect(countPairs("4 0 0 0 0 0")).toBe(6));
  it("rejects malformed input", () =>
    expect(() => countPairs("3 2 3")).toThrow());
});
