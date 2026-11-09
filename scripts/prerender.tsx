import { readFile, writeFile } from "node:fs/promises";
import { renderCampaign, campaignHead } from "../client/src/entry-server";

const file = new URL("../dist/public/index.html", import.meta.url);
const template = await readFile(file, "utf8");
const result = template
  .replace('<div id="root"></div>', `<div id="root">${renderCampaign()}</div>`)
  .replace(
    "<!--campaign-schema-->",
    campaignHead(process.env.PUBLIC_SITE_URL ?? "")
  );
await writeFile(file, result);
console.log(
  "Campaign prerender: full public HTML and structured data generated."
);
