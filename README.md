# Black Friday da IA 2026 — Onsmart.AI

Landing page responsiva da campanha de **27/11/2026**, com diagnóstico de maturidade, quatro soluções, contagem regressiva, formulário de leads e painel administrativo com exportação CSV.

Esta é uma **cópia pública independente** da versão aprovada em 09/11/2026. Não recebe automaticamente alterações do projeto original no Manus e não inclui seu histórico, credenciais ou banco de leads.

## Conteúdo e tecnologia

A campanha apresenta Imersão em IA, **Mentoria em IA para Líderes**, SON.IA e IA 360°. A mentoria mantém 20 horas, diagnóstico e roadmap. A identidade combina roxo `#D028FD`, ciano `#34F4FD`, fundos escuros e cantos arredondados.

O projeto usa React, TypeScript e Vite no frontend, uma função serverless da Vercel (`api/trpc/[trpc].ts`, tRPC) e **Supabase** (PostgreSQL + Auth). O build entrega HTML público pré-renderizado para SEO; o painel fica em `/admin`, com HTML privado e `noindex`.

## Como funciona

- **Formulário:** a função grava o lead no Supabase (`public.bfia_leads`) com a chave secreta, no servidor, e só então devolve o link da comunidade WhatsApp. Reenvios com o mesmo e-mail + WhatsApp atualizam o registro, sem duplicar.
- **Painel `/admin`:** login por e-mail e senha do Supabase Auth. O servidor valida o token da sessão e só libera a conta cujo UUID está em `LEADS_ADMIN_USER_ID` (e, se definido, cujo e-mail coincide com `LEADS_ADMIN_EMAIL`). Há filtros e exportação CSV (neutralização de fórmulas, limite de 10.000 linhas).
- **Segurança:** a chave publicável (`VITE_SUPABASE_PUBLISHABLE_KEY`) vai ao navegador apenas para o login. A chave secreta (`SUPABASE_SECRET_KEY`) existe só nas variáveis privadas da Vercel. As tabelas têm RLS e nenhum acesso anônimo.

## Configurar o Supabase

Crie as tabelas executando manualmente, no SQL Editor do Supabase, o arquivo `supabase/schema.sql` deste repositório (cria `bfia_leads`, `bfia_lead_interests`, o registro privado de admin, RLS e permissões), e crie o usuário do painel em *Authentication > Users*. Depois registre o UUID dele conforme o trecho comentado no final do SQL e copie o mesmo UUID para `LEADS_ADMIN_USER_ID`.

## Publicar na Vercel

1. *Add New > Project* e importe este repositório (preset **Vite**; o `vercel.json` já define instalação, build e a pasta de saída `dist/public`).
2. Em *Environment Variables*, cadastre as variáveis de `.env.example` (as quatro obrigatórias de Supabase e `LEADS_ADMIN_USER_ID`). Chaves secretas nunca levam o prefixo `VITE_`.
3. No Supabase, em *Authentication > URL Configuration*, informe a URL real do site (Site URL) e a adicione às Redirect URLs.
4. Faça o deploy. Variáveis `VITE_` só entram no build seguinte, então redeploy após alterá-las.

O limitador de tentativas do formulário é em memória por instância da função. Para proteção forte contra abuso, ative o *Vercel Firewall / Rate Limiting* no projeto.

## Executar e validar

Use Node.js 22 e pnpm 10.18.0:

```bash
corepack enable
corepack prepare pnpm@10.18.0 --activate
pnpm install --frozen-lockfile
pnpm check   # tipos
pnpm test    # testes (Supabase simulado em memória)
pnpm build   # build de produção em dist/public
```

Para rodar página e API localmente: `npx vercel dev` (com as variáveis em `.env.local`, que o Git ignora). `pnpm build:static` gera só o frontend, sem função de API (formulário e painel não funcionam nesse modo).

As imagens de campanha estão em `client/public/images/`. A imagem de compartilhamento social usa uma URL pública de CDN da logo.

## Segurança e propriedade

Arquivos `.env`, chaves, dados de leads, dependências e builds não são versionados. Os testes usam identidades reservadas de exemplo e um Supabase simulado em memória. Nunca adicione CSV de contatos, dumps ou tokens ao repositório.

O repositório público permite inspecionar o código, mas isso não concede uma licença adicional para reutilizar marcas, fotografia ou materiais da Onsmart. Consulte `ASSETS.md` para as fontes dos recursos visuais.
