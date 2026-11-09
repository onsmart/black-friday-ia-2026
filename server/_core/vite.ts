import express, { type Express } from "express";
import fs from "node:fs";
import { type Server } from "node:http";
import { nanoid } from "nanoid";
import path from "node:path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";

export function privatePage(template: string, isNotFound = false): string {
  return template
    .replace(
      /<div id="root">[\s\S]*<\/div>\s*<script src="\/api\/platform\/config\.js"><\/script>/,
      '<div id="root"></div>\n<script src="/api/platform/config.js"></script>'
    )
    .replace(
      /<title>[\s\S]*?<\/title>/,
      `<title>${isNotFound ? "Página não encontrada" : "Painel de leads"} | Onsmart.AI</title>`
    )
    .replace(
      /<meta\s+(?:name="(?:description|keywords|twitter:[^"]+)"|property="og:[^"]+")[^>]*>/g,
      ""
    )
    .replace(/<link rel="canonical"[^>]*>/g, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(
      "</head>",
      '<meta name="robots" content="noindex, nofollow" /></head>'
    );
}

export async function setupVite(app: Express, server: Server) {
  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: { middlewareMode: true, hmr: { server }, allowedHosts: true },
    appType: "custom",
  });
  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    try {
      const pathname = new URL(req.originalUrl, "http://internal.invalid")
        .pathname;
      const isHome = pathname === "/";
      const isAdmin = pathname === "/admin";
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );
      let template = await fs.promises.readFile(clientTemplate, "utf8");
      template = template.replace(
        'src="/src/main.tsx"',
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      if (isHome) {
        const { renderCampaign, campaignHead } = await vite.ssrLoadModule(
          "/src/entry-server.tsx"
        );
        template = template
          .replace(
            '<div id="root"></div>',
            `<div id="root">${renderCampaign()}</div>`
          )
          .replace(
            "<!--campaign-schema-->",
            campaignHead(process.env.PUBLIC_SITE_URL ?? "")
          );
      } else {
        template = privatePage(template, !isAdmin);
      }
      const page = await vite.transformIndexHtml(req.originalUrl, template);
      res
        .status(isHome || isAdmin ? 200 : 404)
        .set({ "Content-Type": "text/html", "Cache-Control": "no-store" })
        .end(page);
    } catch (error) {
      vite.ssrFixStacktrace(error as Error);
      next(error);
    }
  });
}

export function serveStatic(app: Express) {
  const distPath = path.resolve(import.meta.dirname, "public");
  if (!fs.existsSync(distPath))
    throw new Error("Production frontend build is missing");
  app.use(express.static(distPath, { index: false }));
  const template = fs.readFileSync(
    path.resolve(distPath, "index.html"),
    "utf8"
  );
  app.get("/", (_req, res) => res.type("html").send(template));
  app.get("/admin", (_req, res) => {
    res
      .set({
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      })
      .type("html")
      .send(privatePage(template));
  });
  app.use("*", (_req, res) =>
    res.status(404).type("html").send(privatePage(template, true))
  );
}
