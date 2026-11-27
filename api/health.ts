import { databaseHealth } from "../server/leads.js";

// GET /api/health — diagnóstico da conexão com o Supabase (sem segredos).
export async function GET(): Promise<Response> {
  const result = await databaseHealth();
  return Response.json(result, {
    status: result.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
