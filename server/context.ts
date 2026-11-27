import { getSupabaseAdmin } from "./supabase.js";

export type AuthUser = {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
};

export type TrpcContext = {
  req: Request;
  user: AuthUser | null;
};

function bearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1]?.trim() || null;
}

/**
 * Valida o JWT do Supabase Auth enviado pelo painel. A validação é feita pelo
 * próprio Supabase (auth.getUser), nunca confiando em dados vindos do navegador.
 */
export async function createContext(req: Request): Promise<TrpcContext> {
  const token = bearerToken(req);
  const admin = getSupabaseAdmin();
  if (!token || !admin) return { req, user: null };
  try {
    const { data, error } = await admin.auth.getUser(token);
    if (error || !data.user) return { req, user: null };
    return {
      req,
      user: {
        id: data.user.id,
        email: data.user.email ?? null,
        emailConfirmed: Boolean(data.user.email_confirmed_at),
      },
    };
  } catch {
    return { req, user: null };
  }
}
