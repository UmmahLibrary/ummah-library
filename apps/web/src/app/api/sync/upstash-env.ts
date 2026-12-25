/**
 * Which Upstash REST credentials the sync endpoint uses, from env.
 *
 * Two naming schemes exist for the same database: the Upstash console's
 * `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`, and the
 * `KV_REST_API_URL` / `KV_REST_API_TOKEN` pair that the Vercel Marketplace Upstash
 * integration adds when a database is connected to the project. Either pair turns
 * sync on; the `UPSTASH_*` pair wins when both are complete. The two are never
 * mixed, so a stale half of one pair can't pair with the other's half.
 */
export interface UpstashRestCredentials {
  url: string;
  token: string;
}

export function upstashRestFromEnv(
  env: Record<string, string | undefined>,
): UpstashRestCredentials | null {
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN };
  }
  if (env.KV_REST_API_URL && env.KV_REST_API_TOKEN) {
    return { url: env.KV_REST_API_URL, token: env.KV_REST_API_TOKEN };
  }
  return null;
}
