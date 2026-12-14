import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// "0.1.0" shows as "0.1"; a patch number shows only when it is not 0 (as in the other Nassau apps).
const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };
const version = pkg.version.replace(/\.0$/, "");

/**
 * Local stand-in for src/worker.ts: `npm run dev` answers <base>api/* with the same handler
 * the Webflow Cloud worker uses, so outages work locally without wrangler.
 */
function devApi(): Plugin {
  return {
    name: "powermap-dev-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !/\/api\/[a-z]+(\?|$)/.test(req.url)) return next();
        try {
          const mod = await server.ssrLoadModule("/src/server/api.ts");
          const response: Response | null = await mod.handleApi(new URL(req.url, "http://localhost"));
          if (!response) return next();
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await response.text());
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}

// No `base` here on purpose: Webflow Cloud sets it at build time from the mount path.
export default defineConfig({
  plugins: [react(), devApi()],
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { target: "es2022" },
});
