import { describe, expect, it } from "vitest";
import { earlierStart, windowForJump } from "./reader-window";

describe("windowForJump", () => {
  it("scrolls within the drawn list for a short hop", () => {
    expect(windowForJump(30, 0, 20, 286)).toBeNull();
  });

  it("starts the list at a far target", () => {
    expect(windowForJump(281, 0, 0, 286)).toBe(278);
    expect(windowForJump(100, 0, 281, 286)).toBe(100);
  });

  it("redraws for a target above the drawn list, however close", () => {
    expect(windowForJump(198, 200, 200, 286)).toBe(198);
  });

  it("draws from the opening, header and all, near the top", () => {
    expect(windowForJump(0, 281, 281, 286)).toBe(0);
    expect(windowForJump(6, 100, 100, 286)).toBe(0);
  });
});

describe("earlierStart", () => {
  it("adds a batch of earlier āyāt, stopping at the first", () => {
    expect(earlierStart(281)).toBe(271);
    expect(earlierStart(4)).toBe(0);
  });
});

describe("near the end", () => {
  it("draws enough before the last āyah to be scrollable", () => {
    expect(windowForJump(285, 0, 0, 286)).toBe(278);
    expect(windowForJump(20, 40, 40, 25)).toBe(17);
  });
});
