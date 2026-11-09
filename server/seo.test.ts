import { describe, expect, it } from "vitest";
import { privatePage } from "./_core/vite";

const template =
  '<html><head><title>Campanha</title><meta name="description" content="Campanha pública" /><meta property="og:title" content="Campanha" /><link rel="canonical" href="https://example.com/" /><script type="application/ld+json">{"@type":"FAQPage"}</script></head><body><div id="root"><main><div>Conteúdo público</div></main></div><script src="/api/platform/config.js"></script><script type="module" src="/assets/main.js"></script></body></html>';

describe("HTML privado e status de páginas inexistentes", () => {
  it("remove conteúdo público e metadata da campanha no painel", () => {
    const html = privatePage(template);
    expect(html).toContain('<div id="root"></div>');
    expect(html).not.toContain("Conteúdo público");
    expect(html).not.toContain("FAQPage");
    expect(html).not.toContain("canonical");
    expect(html).toContain('name="robots" content="noindex, nofollow"');
    expect(html).toContain("Painel de leads | Onsmart.AI");
    expect(html).toContain("/assets/main.js");
  });
  it("identifica HTML de página não encontrada", () => {
    expect(privatePage(template, true)).toContain(
      "Página não encontrada | Onsmart.AI"
    );
  });
});
