import { describe, expect, it } from "vitest";
import { KIDS_SURAHS } from "./kids";
import { ayahCountOf } from "./index";

describe("KIDS_SURAHS", () => {
  it("starts with Al-Fātiḥah and lists only short, distinct surahs", () => {
    expect(KIDS_SURAHS[0]).toBe(1);
    expect(new Set(KIDS_SURAHS).size).toBe(KIDS_SURAHS.length);
    for (const n of KIDS_SURAHS) expect(ayahCountOf(n)).toBeLessThanOrEqual(21);
  });
});
