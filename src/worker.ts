/**
 * Webflow Cloud (Cloudflare Workers) entry. Answers <mount path>/api/* and hands every other
 * request to the built single-page app. Outage answers are kept in the edge cache for ten
 * minutes so the upstream is asked at most once per zone in that time.
 */
import { handleApi } from "./server/api";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}
interface Ctx {
  waitUntil(p: Promise<unknown>): void;
}

export default {
  async fetch(request: Request, env: Env, ctx: Ctx): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && /\/api\/[a-z]+$/.test(url.pathname)) {
      const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
      const hit = await cache?.match(request);
      if (hit) return hit;
      const response = await handleApi(url);
      if (response) {
        if (cache && response.ok) ctx.waitUntil(cache.put(request, response.clone()));
        return response;
      }
    }
    return env.ASSETS.fetch(request);
  },
};
