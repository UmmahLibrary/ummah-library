/**
 * Keep-alive for the sync datastore (ADR 0033). Upstash archives a free-tier Redis
 * database once it has seen no requests for a few weeks, which would take
 * `/api/sync` down while its env vars still point at it. A daily cron
 * (`apps/web/vercel.json` → `GET /api/sync/keepalive`) writes one small key so the
 * database always sees traffic, even when no device has synced in a while.
 *
 * Same REST-command shape as the lock and rate limiter (no SDK). The key holds only
 * a timestamp and expires on its own, so it never grows and never touches user data.
 */

/** The key the keep-alive writes. Kept apart from `sync:<accountId>` blobs. */
export const KEEPALIVE_KEY = "sync:keepalive";

/** How long the keep-alive key lives (30 days); each daily run resets it. */
export const KEEPALIVE_TTL_SECONDS = 30 * 24 * 60 * 60;

export interface KeepAlive {
  /** Write the keep-alive key; throws if the datastore can't be reached. */
  touch(now: Date): Promise<void>;
}

export interface UpstashKeepAliveConfig {
  url: string;
  token: string;
  /** Injected fetch — defaults to the global; tests pass a stub. */
  fetchImpl?: typeof fetch;
}

/** Writes {@link KEEPALIVE_KEY} via the Upstash REST command endpoint. */
export class UpstashKeepAlive implements KeepAlive {
  constructor(private readonly cfg: UpstashKeepAliveConfig) {}

  private get fetchImpl(): typeof fetch {
    return this.cfg.fetchImpl ?? fetch;
  }

  async touch(now: Date): Promise<void> {
    const res = await this.fetchImpl(this.cfg.url, {
      method: "POST",
      headers: { authorization: `Bearer ${this.cfg.token}`, "content-type": "application/json" },
      body: JSON.stringify(["SET", KEEPALIVE_KEY, now.toISOString(), "EX", KEEPALIVE_TTL_SECONDS]),
    });
    if (!res.ok) throw new Error(`upstash keep-alive failed (${res.status})`);
  }
}

/** The configured keep-alive from env, or `null` when sync isn't provisioned. */
export function keepAliveFromEnv(env: Record<string, string | undefined>): KeepAlive | null {
  const url = env.UPSTASH_REDIS_REST_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? new UpstashKeepAlive({ url, token }) : null;
}
