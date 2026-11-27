# Black Friday da IA 2026 — Onsmart.AI

Landing page responsiva da campanha de **27/11/2026**, com diagnóstico de maturidade, quatro soluções, contagem regressiva, formulário de leads e painel administrativo com exportação CSV.

Esta é uma **cópia pública independente** da versão aprovada em 09/11/2026. Não recebe automaticamente alterações do projeto original no Manus e não inclui seu histórico, credenciais ou banco de leads.

## Conteúdo e tecnologia

A campanha apresenta Imersão em IA, **Mentoria em IA para Líderes**, SON.IA e IA 360°. A mentoria mantém 20 horas, diagnóstico e roadmap. A identidade combina roxo `#D028FD`, ciano `#34F4FD`, fundos escuros e cantos arredondados.

O projeto usa React, TypeScript e Vite no frontend, uma função serverless da Vercel (`api/trpc/[trpc].ts`, tRPC) e **Vercel Blob** (armazenamento privado) para os leads. O build entrega HTML público pré-renderizado para SEO; o painel fica em `/admin`, com HTML privado e `noindex`.

## Como funciona

- **Formulário:** a função grava o lead no Vercel Blob privado (um arquivo JSON por pessoa, em `leads/`), no servidor, e só então devolve o link da comunidade WhatsApp. Reenvios com o mesmo e-mail + WhatsApp atualizam o registro, sem duplicar. Se a gravação falhar, o visitante não é redirecionado.
- **Painel `/admin`:** acesso por senha (`LEADS_ADMIN_PASSWORD`), conferida no servidor em tempo constante. A senha fica só na aba aberta (sessionStorage). Há filtros e exportação CSV (neutralização de fórmulas, limite de 10.000 linhas).
- **Segurança:** o token do Blob e a senha do painel existem só nas variáveis privadas da Vercel; o store é privado, sem acesso público aos arquivos.

## Armazenamento

Em *Vercel > Storage*, crie um Blob store **privado** e conecte-o ao projeto: a Vercel cria `BLOB_READ_WRITE_TOKEN` automaticamente. Não há banco nem migrações para rodar.

## Publicar na Vercel

1. *Add New > Project* e importe este repositório (preset **Vite**; o `vercel.json` já define instalação, build e a pasta de saída `dist/public`).
2. Em *Environment Variables*, cadastre as variáveis de `.env.example` (`BLOB_READ_WRITE_TOKEN`, criada pela Vercel, e `LEADS_ADMIN_PASSWORD`). Chaves secretas nunca levam o prefixo `VITE_`.
3. Faça o deploy. Depois de alterar variáveis, faça um redeploy para que passem a valer.

O limitador de tentativas do formulário é em memória por instância da função. Para proteção forte contra abuso, ative o *Vercel Firewall / Rate Limiting* no projeto.

## Executar e validar

Use Node.js 22 e pnpm 10.18.0:

```bash
corepack enable
corepack prepare pnpm@10.18.0 --activate
pnpm install --frozen-lockfile
pnpm check   # tipos
pnpm test    # testes (armazenamento simulado em memória)
pnpm build   # build de produção em dist/public
```

Para rodar página e API localmente: `npx vercel dev` (com as variáveis em `.env.local`, que o Git ignora). `pnpm build:static` gera só o frontend, sem função de API (formulário e painel não funcionam nesse modo).

As imagens de campanha estão em `client/public/images/`. A imagem de compartilhamento social usa uma URL pública de CDN da logo.

## Segurança e propriedade

Arquivos `.env`, chaves, dados de leads, dependências e builds não são versionados. Os testes usam identidades reservadas de exemplo e um armazenamento simulado em memória. Nunca adicione CSV de contatos, dumps ou tokens ao repositório.

O repositório público permite inspecionar o código, mas isso não concede uma licença adicional para reutilizar marcas, fotografia ou materiais da Onsmart. Consulte `ASSETS.md` para as fontes dos recursos visuais.
