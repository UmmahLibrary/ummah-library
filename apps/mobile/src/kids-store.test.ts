import { beforeEach, describe, expect, it, vi } from "vitest";

const { mem } = vi.hoisted(() => ({ mem: new Map<string, string>() }));
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      mem.set(k, v);
    },
    removeItem: async (k: string) => {
      mem.delete(k);
    },
  },
}));

import { markKidsFinished, readKidsFinished } from "./kids-store";

beforeEach(() => mem.clear());

describe("kids progress", () => {
  it("keeps each finished surah once, in web's shape", async () => {
    await markKidsFinished(112);
    await markKidsFinished(1);
    await markKidsFinished(112);
    expect(mem.get("ul.kids.finished")).toBe("[112,1]");
    expect([...(await readKidsFinished())]).toEqual([112, 1]);
  });

  it("treats a corrupt record as nothing finished", async () => {
    mem.set("ul.kids.finished", '{"a":1}');
    expect((await readKidsFinished()).size).toBe(0);
  });
});
