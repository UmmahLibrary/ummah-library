import { describe, expect, it } from "vitest";
import { followOffset } from "./follow-offset";

const tall = { wordCount: 100, textHeight: 2000, rowHeight: 2600, viewport: 600 };

describe("followOffset", () => {
  it("leaves a row that fits to the list", () => {
    expect(followOffset({ ...tall, word: 3, rowHeight: 400 })).toBeNull();
    expect(followOffset({ ...tall, word: 3, viewport: 0 })).toBeNull();
  });

  it("starts at the top of a tall āyah", () => {
    expect(followOffset({ ...tall, word: -1 })).toBe(0);
    expect(followOffset({ ...tall, word: 0 })).toBe(0);
  });

  it("moves down with the recited word", () => {
    expect(followOffset({ ...tall, word: 49 })).toBe(750);
    expect(followOffset({ ...tall, word: 74 })).toBe(1250);
  });

  it("never scrolls past the end of the row", () => {
    expect(followOffset({ ...tall, word: 99, textHeight: 2600 })).toBe(2000);
  });
});
