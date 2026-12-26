/**
 * `GET /api/sync/keepalive` — called once a day by the Vercel cron in
 * `apps/web/vercel.json` so the free-tier Upstash database behind sync always sees
 * traffic and is never archived for inactivity (see `../keepalive.ts`).
 *
 * Only Vercel's cron may call it: Vercel sends `Authorization: Bearer $CRON_SECRET`,
 * and the route refuses everything else, including every request when
 * `CRON_SECRET` isn't set. When sync isn't provisioned there is nothing to keep
 * awake, so it answers 204 and does nothing. A failed write answers 502 so it shows
 * up in the cron job's logs.
 */
import { timingSafeEqual } from "node:crypto";
import { keepAliveFromEnv } from "../keepalive";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function json(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

/** Constant-time check of the `Authorization` header against `Bearer $CRON_SECRET`. */
function isCron(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const got = Buffer.from(header);
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function GET(req: Request): Promise<Response> {
  if (!isCron(req.headers.get("authorization"), process.env.CRON_SECRET)) {
    return json({ error: "unauthorized" }, 401);
  }
  const keepAlive = keepAliveFromEnv(process.env);
  if (!keepAlive) return new Response(null, { status: 204 });
  try {
    await keepAlive.touch(new Date());
  } catch {
    return json({ error: "sync datastore unreachable" }, 502);
  }
  return json({ ok: true }, 200);
}
