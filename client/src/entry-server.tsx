import React from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import superjson from "superjson";
import { trpc } from "./lib/trpc";
import Home from "./pages/Home";
import { FAQS } from "@shared/campaign";
import { SOCIAL_IMAGE_URL } from "@shared/assets";

export function renderCampaign(): string {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { enabled: false } },
  });
  const client = trpc.createClient({
    links: [
      httpBatchLink({
        url: "https://localhost.invalid/api/trpc",
        transformer: superjson,
      }),
    ],
  });
  return renderToString(
    <trpc.Provider client={client} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <Home />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

export function campaignHead(publicOrigin = ""): string {
  const origin = /^https:\/\//.test(publicOrigin)
    ? new URL(publicOrigin).origin
    : "";
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      name: "Onsmart.AI",
      description: "Inteligência Artificial aplicada aos negócios.",
    },
    {
      "@type": "WebPage",
      name: "Black Friday da IA 2026 para Empresas | Onsmart.AI",
      inLanguage: "pt-BR",
      ...(origin ? { url: `${origin}/` } : {}),
    },
    {
      "@type": "FAQPage",
      mainEntity: FAQS.map(item => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: { "@type": "Answer", text: item.answer },
      })),
    },
    {
      "@type": "ItemList",
      itemListElement: [
        "Imersão em IA",
        "Mentoria em IA para Líderes",
        "SON.IA",
        "IA 360°",
      ].map((name, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name,
      })),
    },
  ];
  const json = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  }).replace(/</g, "\\u003c");
  const schema = `<script type="application/ld+json">${json}</script>`;
  const social = `<meta property="og:image" content="${SOCIAL_IMAGE_URL}" /><meta name="twitter:image" content="${SOCIAL_IMAGE_URL}" />`;
  const canonical = origin
    ? `<link rel="canonical" href="${origin}/" /><meta property="og:url" content="${origin}/" />`
    : "";
  return `${schema}${social}${canonical}`;
}
