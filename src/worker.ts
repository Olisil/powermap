/**
 * Webflow Cloud (Cloudflare Workers) entry. Answers <mount path>/api/* and hands every other
 * request to the built single-page app.
 *
 * Answers are kept in memory for a few minutes so the upstream services are asked at most once
 * per route in that time (per running instance). The Workers edge cache (`caches.default`) is
 * not available to Webflow Cloud apps: touching it throws, so it is not used.
 */
import { handleApi } from "./server/api";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const kept = new Map<string, { until: number; status: number; body: string; type: string }>();
const KEEP_MS = 10 * 60_000;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && /\/api\/[a-z]+$/.test(url.pathname)) {
      const key = url.pathname + url.search;
      const hit = kept.get(key);
      const headers = (type: string, age: number) => ({ "content-type": type, "cache-control": `public, max-age=${age}` });
      if (hit && hit.until > Date.now()) return new Response(hit.body, { status: hit.status, headers: headers(hit.type, 60) });
      try {
        const response = await handleApi(url);
        if (response) {
          const body = await response.text();
          const type = response.headers.get("content-type") ?? "application/json; charset=utf-8";
          if (response.ok) {
            if (kept.size > 200) kept.clear();
            // An answer with a source missing is kept only briefly, so the next request asks again.
            const keep = body.includes('"partial":true') ? 20_000 : ttl(url);
            kept.set(key, { until: Date.now() + keep, status: response.status, body, type });
          }
          const age = body.includes('"partial":true') ? 15 : 60;
          return new Response(body, { status: response.status, headers: response.ok ? headers(type, age) : { "content-type": type, "cache-control": "no-store" } });
        }
      } catch (e) {
        return new Response(JSON.stringify({ error: "server", detail: e instanceof Error ? e.message : String(e) }), {
          status: 500,
          headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
        });
      }
    }
    return env.ASSETS.fetch(request);
  },
};

/** How long an answer is reused: live flows a couple of minutes, everything else ten. */
function ttl(url: URL): number {
  return /\/api\/flows$/.test(url.pathname) ? 2 * 60_000 : KEEP_MS;
}
