import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: { key: string; client: SupabaseClient } | null = null;

/**
 * Cliente Supabase exclusivo do servidor (funções da Vercel).
 * Usa a chave secreta (sb_secret_...), que ignora RLS: nunca a envie ao navegador.
 * Retorna null quando as variáveis não estão configuradas.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) return null;
  const cacheKey = `${url}|${key}`;
  if (cached?.key === cacheKey) return cached.client;
  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cached = { key: cacheKey, client };
  return client;
}
