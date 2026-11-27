import { storageHealth } from "../server/leads.js";
// GET /api/health — diagnóstico do armazenamento de leads (sem segredos).
export async function GET(): Promise<Response> {
  const result = await storageHealth();
  return Response.json(result, {
    status: result.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
