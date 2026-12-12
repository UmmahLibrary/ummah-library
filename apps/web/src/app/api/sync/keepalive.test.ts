import { describe, expect, it } from "vitest";
import {
  KEEPALIVE_KEY,
  KEEPALIVE_TTL_SECONDS,
  UpstashKeepAlive,
  keepAliveFromEnv,
} from "./keepalive";

describe("UpstashKeepAlive", () => {
  it("SETs the keep-alive key with a timestamp and an expiry", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ result: "OK" }), { status: 200 });
    }) as unknown as typeof fetch;
    const ka = new UpstashKeepAlive({ url: "https://u", token: "t", fetchImpl });

    await ka.touch(new Date("2026-12-12T03:00:00.000Z"));

    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://u");
    expect(calls[0]!.init.method).toBe("POST");
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe("Bearer t");
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual([
      "SET",
      KEEPALIVE_KEY,
      "2026-12-12T03:00:00.000Z",
      "EX",
      KEEPALIVE_TTL_SECONDS,
    ]);
  });

  it("throws when Upstash rejects the command", async () => {
    const fetchImpl = (async () =>
      new Response("nope", { status: 500 })) as unknown as typeof fetch;
    const ka = new UpstashKeepAlive({ url: "https://u", token: "t", fetchImpl });
    await expect(ka.touch(new Date())).rejects.toThrow("500");
  });
});

describe("keepAliveFromEnv", () => {
  it("is null until both Upstash vars are set", () => {
    expect(keepAliveFromEnv({})).toBeNull();
    expect(keepAliveFromEnv({ UPSTASH_REDIS_REST_URL: "https://u" })).toBeNull();
    expect(keepAliveFromEnv({ UPSTASH_REDIS_REST_TOKEN: "t" })).toBeNull();
  });

  it("returns an Upstash keep-alive when provisioned", () => {
    const ka = keepAliveFromEnv({
      UPSTASH_REDIS_REST_URL: "https://u",
      UPSTASH_REDIS_REST_TOKEN: "t",
    });
    expect(ka).toBeInstanceOf(UpstashKeepAlive);
  });
});
