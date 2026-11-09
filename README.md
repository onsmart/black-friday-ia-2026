# Black Friday da IA 2026 — Onsmart.AI

Landing page responsiva da campanha de **27/11/2026**, com diagnóstico de maturidade, quatro soluções, contagem regressiva, formulário de leads e painel administrativo com exportação CSV.

Esta é uma **cópia pública independente** da versão aprovada em 09/11/2026. Não recebe automaticamente alterações do projeto original no Manus e não inclui seu histórico, credenciais ou banco de leads.

## Conteúdo e tecnologia

A campanha apresenta Imersão em IA, **Mentoria em IA para Líderes**, SON.IA e IA 360°. A mentoria mantém 20 horas, diagnóstico e roadmap. A identidade combina roxo `#D028FD`, ciano `#34F4FD`, fundos escuros e cantos arredondados.

O projeto usa React, TypeScript, Vite, Express, tRPC, Drizzle e MySQL. O build entrega HTML público pré-renderizado para SEO; o painel está em `/admin`, protegido no servidor, fora da indexação.

## Executar e validar

Use Node.js 22 e pnpm 10.18.0:

```bash
corepack enable
corepack prepare pnpm@10.18.0 --activate
pnpm install --frozen-lockfile
pnpm dev
```

A página responde na porta 3000 por padrão. O script de desenvolvimento não carrega `.env` automaticamente: injete as variáveis pela sua ferramenta de execução ou pelo ambiente do processo. Consulte `.env.example` para os nomes, sem preencher ou versionar credenciais reais.

```bash
pnpm check
pnpm test
pnpm build
pnpm start
```

Para uma prévia apenas visual, `pnpm dev:static` executa o frontend. O cadastro e o painel precisam do backend e de suas integrações configuradas.

## Backend e publicação em outro ambiente

Enviar código ao GitHub **não publica a landing page** nem transfere o banco. Para operar fora do Manus, configure MySQL e a autenticação OAuth/projeto necessários, ou adapte a autenticação para seu provedor autorizado. As integrações de serviços Manus presentes no código precisam das configurações válidas do projeto; não são provisionadas por este repositório.

`DATABASE_URL` deve apontar para o banco de destino. Após configurar o ambiente, `pnpm db:migrate` aplica as migrations de esquema; nenhuma migration contém registros de leads. Não execute testes com gravação contra uma base real.

`LEADS_ADMIN_EMAIL` define os e-mails autorizados no servidor, separados por vírgula. Se estiver vazio, o painel **nega acesso a todos**, inclusive a usuários com papel administrativo genérico. Configure essa variável somente no ambiente privado de execução; não há um e-mail pessoal embutido na cópia pública.

O formulário persiste o contato antes de direcionar para a comunidade WhatsApp definida em `shared/campaign.ts`. O painel aplica filtros e exporta CSV com neutralização de fórmulas e limite explícito de 10.000 registros por arquivo.

As imagens de campanha estão em `client/public/images/` e são servidas por caminhos locais `/images/`, sem depender do armazenamento do projeto original. A imagem de compartilhamento social usa uma URL CDN pública da logo.

`PUBLIC_SITE_URL`, quando configurada com a origem HTTPS definitiva, habilita os metadados de origem pública. Não use URLs temporárias de desenvolvimento. O `Dockerfile` fornece um caminho de execução com servidor Node; escolher outro provedor ou Vercel exige conferir o suporte ao backend Express, ao banco e à autenticação.

## Segurança e propriedade

Arquivos `.env`, chaves, dados de leads, dependências e builds não são versionados. Os testes usam identidades reservadas de exemplo e banco simulado. Nunca adicione CSV de contatos, dumps ou tokens ao repositório.

O repositório público permite inspecionar o código, mas isso não concede uma licença adicional para reutilizar marcas, fotografia ou materiais da Onsmart. Consulte `ASSETS.md` para as fontes dos recursos visuais.
