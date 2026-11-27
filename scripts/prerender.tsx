import { mkdir, readFile, writeFile } from "node:fs/promises";
import { renderCampaign, campaignHead } from "../client/src/entry-server";
import { privatePage } from "./private-page";

const dist = new URL("../dist/public/", import.meta.url);
const template = await readFile(new URL("index.html", dist), "utf8");

// Origem pública (somente https). Na Vercel, PUBLIC_SITE_URL tem prioridade.
const configured =
  process.env.PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "");
const origin = /^https:\/\//.test(configured) ? new URL(configured).origin : "";

const home = template
  .replace('<div id="root"></div>', `<div id="root">${renderCampaign()}</div>`)
  .replace("<!--campaign-schema-->", campaignHead(origin));
await writeFile(new URL("index.html", dist), home);

// /admin (Vercel serve admin/index.html em /admin) e 404.html: HTML privado e noindex.
await mkdir(new URL("admin/", dist), { recursive: true });
await writeFile(new URL("admin/index.html", dist), privatePage(template));
await writeFile(new URL("404.html", dist), privatePage(template, true));

await writeFile(
  new URL("robots.txt", dist),
  `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n${
    origin ? `\nSitemap: ${origin}/sitemap.xml` : ""
  }\n`
);
await writeFile(
  new URL("sitemap.xml", dist),
  `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${
    origin ? `<url><loc>${origin}/</loc></url>` : ""
  }</urlset>`
);
console.log("Campaign prerender: home, /admin privado, 404, robots e sitemap gerados.");
