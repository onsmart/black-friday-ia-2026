import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.use(express.json({ limit: "32kb" }));
  app.use(express.urlencoded({ limit: "32kb", extended: true }));
  app.get("/robots.txt", (_req, res) => {
    const origin = process.env.PUBLIC_SITE_URL;
    const sitemap =
      origin && /^https:\/\//.test(origin)
        ? `\nSitemap: ${new URL(origin).origin}/sitemap.xml`
        : "";
    res
      .type("text/plain")
      .send(
        `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n${sitemap}\n`
      );
  });
  app.get("/sitemap.xml", (_req, res) => {
    const origin = process.env.PUBLIC_SITE_URL;
    const entry =
      origin && /^https:\/\//.test(origin)
        ? `<url><loc>${new URL(origin).origin}/</loc></url>`
        : "";
    res
      .type("application/xml")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entry}</urlset>`
      );
  });
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res
      .set("Cache-Control", "no-store")
      .type("application/javascript")
      .send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid PORT");
  server.on("error", error => {
    console.error("Server failed:", error.message);
    process.exit(1);
  });
  server.listen(port, "0.0.0.0", () =>
    console.log(`Server listening on port ${port}`)
  );
}

startServer().catch(error => {
  console.error(error);
  process.exit(1);
});
