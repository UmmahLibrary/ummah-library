import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const SECRET = "test-cron-secret-0123456789";

function get(auth?: string): Request {
  return new Request("http://localhost/api/sync/keepalive", {
    headers: auth ? { authorization: auth } : {},
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GET /api/sync/keepalive", () => {
  it("refuses every request when CRON_SECRET isn't set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await GET(get(`Bearer ${SECRET}`))).status).toBe(401);
  });

  it("refuses a missing or wrong secret", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    expect((await GET(get())).status).toBe(401);
    expect((await GET(get("Bearer wrong"))).status).toBe(401);
  });

  it("does nothing (204) when sync isn't provisioned", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "");
    vi.stubEnv("KV_REST_API_TOKEN", "");
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect((await GET(get(`Bearer ${SECRET}`))).status).toBe(204);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("writes the keep-alive key when provisioned", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://u");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "t");
    const fetchSpy = vi.fn(
      async () => new Response(JSON.stringify({ result: "OK" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    const res = await GET(get(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("uses the Vercel Marketplace setting names when those are the ones set", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
    vi.stubEnv("KV_REST_API_URL", "https://k");
    vi.stubEnv("KV_REST_API_TOKEN", "kt");
    const fetchSpy = vi.fn(
      async () => new Response(JSON.stringify({ result: "OK" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchSpy);
    expect((await GET(get(`Bearer ${SECRET}`))).status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledWith("https://k", expect.anything());
  });

    it("answers 502 when the datastore can't be reached", async () => {
    vi.stubEnv("CRON_SECRET", SECRET);
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://u");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "t");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 503 })));
    expect((await GET(get(`Bearer ${SECRET}`))).status).toBe(502);
  });
});
