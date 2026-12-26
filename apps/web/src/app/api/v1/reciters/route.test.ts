import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("GET /api/v1/reciters", () => {
  it("lists every reciter with what a client needs to play them", async () => {
    const { count, reciters } = (await (await GET()).json()) as {
      count: number;
      reciters: { id: string; name: string; audioUrlTemplate: string }[];
    };
    expect(count).toBe(reciters.length);
    expect(reciters.length).toBeGreaterThan(1);
    expect(reciters.map((r) => r.id)).toContain("alafasy");
    for (const r of reciters) {
      expect(r.name).toBeTruthy();
      expect(r.audioUrlTemplate).toContain("{ayah:3}");
    }
  });
});
