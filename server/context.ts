import { createHash, timingSafeEqual } from "node:crypto";

export type TrpcContext = {
  req: Request;
  /** true quando a requisição traz a senha correta do painel. */
  isAdmin: boolean;
  /** true quando alguma senha foi enviada (correta ou não). */
  triedAdmin: boolean;
};

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Compara a senha enviada com LEADS_ADMIN_PASSWORD em tempo constante. */
export function isValidAdminKey(provided: string | null | undefined): boolean {
  const expected = process.env.LEADS_ADMIN_PASSWORD?.trim();
  if (!expected || !provided) return false;
  return timingSafeEqual(digest(provided.trim()), digest(expected));
}

export async function createContext(req: Request): Promise<TrpcContext> {
  const provided = req.headers.get("x-admin-key");
  return {
    req,
    isAdmin: isValidAdminKey(provided),
    triedAdmin: Boolean(provided?.trim()),
  };
}
