/**
 * Gera a versão "privada" do index.html (painel e página 404): sem conteúdo
 * público da campanha, sem metadados de SEO e com noindex.
 */
export function privatePage(template: string, isNotFound = false): string {
  return template
    .replace(/<div id="root">[\s\S]*?<\/div>(\s*<script type="module")/, '<div id="root"></div>$1')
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
