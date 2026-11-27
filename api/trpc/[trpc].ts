import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { createContext } from "../../server/context.js";
import { appRouter } from "../../server/routers.js";

// Função serverless da Vercel (Node.js). Responde a /api/trpc/*.
function handler(req: Request): Promise<Response> {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () => createContext(req),
  });
}

export const GET = handler;
export const POST = handler;
