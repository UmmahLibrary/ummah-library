import { describe, expect, it } from "vitest";
import { parsePlaces, sameSource, sourceUrl, withPlace } from "./session";

describe("recitation session", () => {
  it("tells readers apart by kind as well as number", () => {
    expect(sameSource({ kind: "surah", id: 2 }, { kind: "surah", id: 2 })).toBe(true);
    expect(sameSource({ kind: "surah", id: 2 }, { kind: "juz", id: 2 })).toBe(false);
  });

  it("links back to the reader being recited", () => {
    const verse = { sura: 2, aya: 17 };
    expect(sourceUrl({ kind: "surah", id: 2 }, verse)).toBe("ummahlibrary://surah/2?aya=17");
    expect(sourceUrl({ kind: "juz", id: 1 }, verse)).toBe("ummahlibrary://juz/1");
    expect(sourceUrl({ kind: "kids", id: 114 }, verse)).toBe("ummahlibrary://kids/114");
  });

  it("remembers and forgets a place per reader", () => {
    const surah = { kind: "surah", id: 2 } as const;
    const places = withPlace({}, surah, { sura: 2, aya: 17 });
    expect(places).toEqual({ "surah:2": { sura: 2, aya: 17 } });
    expect(withPlace(places, surah, null)).toEqual({});
  });

  it("ignores a corrupt stored record", () => {
    expect(parsePlaces(null)).toEqual({});
    expect(parsePlaces("nonsense")).toEqual({});
    expect(parsePlaces("[1]")).toEqual({});
    expect(parsePlaces('{"surah:1":null,"surah:2":{"sura":2,"aya":3}}')).toEqual({
      "surah:2": { sura: 2, aya: 3 },
    });
  });
});
