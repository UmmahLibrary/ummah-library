import { describe, expect, it } from "vitest";
import { upstashRestFromEnv } from "./upstash-env";

describe("upstashRestFromEnv", () => {
  it("is null with no complete pair", () => {
    expect(upstashRestFromEnv({})).toBeNull();
    expect(upstashRestFromEnv({ UPSTASH_REDIS_REST_URL: "https://u" })).toBeNull();
    expect(upstashRestFromEnv({ KV_REST_API_TOKEN: "t" })).toBeNull();
  });

  it("reads the Upstash console pair", () => {
    expect(
      upstashRestFromEnv({ UPSTASH_REDIS_REST_URL: "https://u", UPSTASH_REDIS_REST_TOKEN: "t" }),
    ).toEqual({ url: "https://u", token: "t" });
  });

  it("reads the Vercel Marketplace pair", () => {
    expect(upstashRestFromEnv({ KV_REST_API_URL: "https://k", KV_REST_API_TOKEN: "kt" })).toEqual({
      url: "https://k",
      token: "kt",
    });
  });

  it("prefers the Upstash pair when both are complete", () => {
    expect(
      upstashRestFromEnv({
        UPSTASH_REDIS_REST_URL: "https://u",
        UPSTASH_REDIS_REST_TOKEN: "t",
        KV_REST_API_URL: "https://k",
        KV_REST_API_TOKEN: "kt",
      }),
    ).toEqual({ url: "https://u", token: "t" });
  });

  it("never mixes halves of the two pairs", () => {
    expect(
      upstashRestFromEnv({ UPSTASH_REDIS_REST_URL: "https://u", KV_REST_API_TOKEN: "kt" }),
    ).toBeNull();
  });
});
