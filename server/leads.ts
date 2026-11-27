import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { LEAD_CHALLENGES, type LeadChallenge } from "../shared/leads.js";
import type { AuthUser, TrpcContext } from "./context.js";
import { getSupabaseAdmin } from "./supabase.js";

export type { LeadChallenge };

export const LEADS_REDIRECT_URL =
  "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU";
export const LEADS_CONSENT_VERSION = "black-friday-ia-2026-v1";
export const LEADS_EXPORT_FILENAME = "black-friday-ia-2026-leads.csv";
export const LEADS_EXPORT_MAX_ROWS = 10_000;

const LEADS_TABLE = "bfia_leads";
const INTERESTS_TABLE = "bfia_lead_interests";
const PAGE_CHUNK = 1000; // limite padrão de linhas por requisição do Supabase (PostgREST)

const BRAZIL_TIME_ZONE = "America/Sao_Paulo";
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const SUBMIT_RATE_LIMIT = 8;
const INTEREST_RATE_LIMIT = 30;
const RATE_LIMITER_MAX_ENTRIES = 10_000;

type RateBucket = { count: number; resetAt: number };
const rateBuckets = new Map<string, RateBucket>();

export const leadChallengeSchema = z.enum(LEAD_CHALLENGES);

const whatsappInputSchema = z
  .string()
  .trim()
  .min(1, "Informe um WhatsApp")
  .max(30, "WhatsApp inválido")
  .refine(value => /^\+?[0-9()\- ]+$/.test(value), {
    message: "WhatsApp inválido",
  })
  .transform(value => value.replace(/\D/g, ""))
  .refine(value => /^\d{10,15}$/.test(value), {
    message: "WhatsApp deve ter entre 10 e 15 dígitos",
  });

export const leadSubmitSchema = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().min(2).max(160),
  role: z.string().trim().min(2).max(120),
  email: z
    .string()
    .trim()
    .max(254)
    .email()
    .transform(value => value.toLowerCase()),
  whatsapp: whatsappInputSchema,
  challenge: leadChallengeSchema.optional(),
  consent: z.literal(true),
  website: z
    .string()
    .trim()
    .max(200)
    .refine(value => value.length === 0, "Solicitação inválida"),
});

export type LeadSubmitInput = z.infer<typeof leadSubmitSchema>;

export const leadListInputSchema = z.object({
  search: z.string().trim().max(120).optional(),
  challenge: leadChallengeSchema.optional(),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(50).default(50),
});

export type LeadListInput = z.infer<typeof leadListInputSchema>;

export const leadExportInputSchema = z.object({
  search: z.string().trim().max(120).optional(),
  challenge: leadChallengeSchema.optional(),
});

export type LeadExportInput = z.infer<typeof leadExportInputSchema>;

export const leadInterestInputSchema = z.object({
  challenge: leadChallengeSchema,
});

function badRequest(message: string): TRPCError {
  return new TRPCError({ code: "BAD_REQUEST", message });
}

type DbError = { code?: string; message?: string; hint?: string | null } | null;

// Registra no log da função (Vercel > Logs) o motivo da falha, sem dados do lead.
function persistenceFailure(where = "db", error?: DbError): TRPCError {
  console.error(
    `[leads] falha em ${where}:`,
    error ? `${error.code ?? ""} ${error.message ?? ""} ${error.hint ?? ""}`.trim() : "sem detalhe"
  );
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Não foi possível salvar ou consultar os leads agora.",
  });
}

function requireDatabase(): SupabaseClient {
  const db = getSupabaseAdmin();
  if (!db)
    throw persistenceFailure("config", {
      message: "SUPABASE_URL ou SUPABASE_SECRET_KEY ausente",
    });
  return db;
}

// ---------------------------------------------------------------------------
// Autorização do painel: somente o(s) UUID(s) do Supabase Auth listados em
// LEADS_ADMIN_USER_ID. Se LEADS_ADMIN_EMAIL também estiver definido, o e-mail da
// sessão precisa coincidir. Variáveis vazias negam todo o acesso administrativo.
// ---------------------------------------------------------------------------
function envList(name: string): Set<string> {
  return new Set(
    (process.env[name] ?? "")
      .split(",")
      .map(value => value.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isLeadOwner(
  user: Pick<AuthUser, "id" | "email" | "emailConfirmed"> | null | undefined
): boolean {
  if (!user || !user.emailConfirmed) return false;
  const ids = envList("LEADS_ADMIN_USER_ID");
  if (ids.size === 0 || !ids.has(user.id.toLowerCase())) return false;
  const emails = envList("LEADS_ADMIN_EMAIL");
  if (emails.size > 0) {
    return emails.has((user.email ?? "").trim().toLowerCase());
  }
  return true;
}

export function requireLeadOwner(
  user: AuthUser | null | undefined
): asserts user is AuthUser {
  if (!user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Faça login para acessar o painel.",
    });
  }
  if (!isLeadOwner(user)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Sua conta não tem permissão para acessar este painel.",
    });
  }
}

export function getLeadAccess(user: AuthUser | null | undefined) {
  return {
    authenticated: Boolean(user),
    authorized: isLeadOwner(user),
  } as const;
}

function getClientIp(ctx: TrpcContext): string {
  const forwarded = ctx.req.headers.get("x-forwarded-for");
  return (
    forwarded?.split(",")[0]?.trim() ||
    ctx.req.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function rateLimitKey(action: string, ip: string): string {
  return `${action}:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
}

// Limitador em memória: reduz abuso por instância da função, mas não é global em
// ambiente serverless. Para proteção forte, ative o Vercel Firewall / Rate Limiting.
function consumeRateLimit(key: string, max: number, now = Date.now()): boolean {
  for (const [storedKey, bucket] of rateBuckets) {
    if (bucket.resetAt <= now) rateBuckets.delete(storedKey);
  }
  let bucket = rateBuckets.get(key);
  if (!bucket) {
    if (rateBuckets.size >= RATE_LIMITER_MAX_ENTRIES) {
      const oldestKey = rateBuckets.keys().next().value;
      if (oldestKey) rateBuckets.delete(oldestKey);
    }
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    rateBuckets.set(key, bucket);
  }
  if (bucket.count >= max) return false;
  bucket.count += 1;
  return true;
}

function assertRateLimit(
  ctx: TrpcContext,
  action: string,
  max: number
): void {
  if (!consumeRateLimit(rateLimitKey(action, getClientIp(ctx)), max)) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    });
  }
}

function getTimeZoneParts(dateValue: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BRAZIL_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(dateValue);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return {
    year: Number(values.year),
    month: Number(values.month),
    day: Number(values.day),
    hour: Number(values.hour),
    minute: Number(values.minute),
    second: Number(values.second),
  };
}

function getTimeZoneOffsetMs(dateValue: Date): number {
  const parts = getTimeZoneParts(dateValue);
  return (
    Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
    ) - dateValue.getTime()
  );
}

function getBrasiliaDateKey(dateValue: Date): string {
  const parts = getTimeZoneParts(dateValue);
  return [
    parts.year,
    String(parts.month).padStart(2, "0"),
    String(parts.day).padStart(2, "0"),
  ].join("-");
}

function getBrasiliaTodayRange(now = new Date()): { start: Date; end: Date } {
  const parts = getTimeZoneParts(now);
  const wallMidnight = Date.UTC(parts.year, parts.month - 1, parts.day);
  const start = new Date(
    wallMidnight - getTimeZoneOffsetMs(new Date(wallMidnight))
  );
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

export function formatBrasiliaDate(
  dateValue: Date | string | null | undefined
): string {
  if (!dateValue) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: BRAZIL_TIME_ZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(dateValue));
}


type LeadDbRow = {
  id: number;
  name: string;
  company: string;
  role: string;
  email: string;
  whatsapp: string;
  challenge: LeadChallenge | null;
  consent: boolean;
  consent_version: string;
  consented_at: string;
  created_at: string;
  updated_at: string;
};

export type LeadRow = {
  id: number;
  name: string;
  company: string;
  role: string;
  email: string;
  whatsapp: string;
  challenge: LeadChallenge | null;
  consent: boolean;
  consentVersion: string;
  consentedAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

function toLeadRow(row: LeadDbRow): LeadRow {
  return {
    id: Number(row.id),
    name: row.name,
    company: row.company,
    role: row.role,
    email: row.email,
    whatsapp: row.whatsapp,
    challenge: row.challenge,
    consent: row.consent,
    consentVersion: row.consent_version,
    consentedAt: new Date(row.consented_at),
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyLeadFilters<Q extends { eq: any; or: any }>(
  query: Q,
  input: { search?: string; challenge?: LeadChallenge }
): Q {
  let next = query;
  if (input.challenge) next = next.eq("challenge", input.challenge);
  // Remove caracteres que alterariam a sintaxe do filtro PostgREST.
  const search = (input.search ?? "").replace(/[,()"\\*%]/g, " ").trim();
  if (search) {
    const term = `"*${search}*"`;
    next = next.or(
      ["name", "company", "role", "email"]
        .map(column => `${column}.ilike.${term}`)
        .join(",")
    );
  }
  return next;
}

function isUniqueViolation(error: { code?: string } | null): boolean {
  return error?.code === "23505";
}

export async function persistLead(input: LeadSubmitInput): Promise<void> {
  const db = requireDatabase();
  const now = new Date().toISOString();
  const update = async () =>
    db
      .from(LEADS_TABLE)
      .update({
        name: input.name,
        company: input.company,
        role: input.role,
        challenge: input.challenge ?? null,
        consent: true,
        consent_version: LEADS_CONSENT_VERSION,
        consented_at: now,
      })
      .eq("email", input.email)
      .eq("whatsapp", input.whatsapp);

  const existing = await db
    .from(LEADS_TABLE)
    .select("id")
    .eq("email", input.email)
    .eq("whatsapp", input.whatsapp)
    .limit(1);
  if (existing.error) throw persistenceFailure("lead.select", existing.error);

  if (existing.data && existing.data.length > 0) {
    const result = await update();
    if (result.error) throw persistenceFailure("lead.update", result.error);
    return;
  }

  const inserted = await db.from(LEADS_TABLE).insert({
    name: input.name,
    company: input.company,
    role: input.role,
    email: input.email,
    whatsapp: input.whatsapp,
    challenge: input.challenge ?? null,
    consent: true,
    consent_version: LEADS_CONSENT_VERSION,
    consented_at: now,
  });
  if (inserted.error) {
    // Envio duplicado simultâneo: o par e-mail + WhatsApp já existe, então atualiza.
    if (isUniqueViolation(inserted.error)) {
      const result = await update();
      if (!result.error) return;
      throw persistenceFailure("lead.update", result.error);
    }
    throw persistenceFailure("lead.insert", inserted.error);
  }
}

export async function submitLead(
  ctx: TrpcContext,
  rawInput: unknown
): Promise<{ success: true; redirectUrl: string }> {
  assertRateLimit(ctx, "submit", SUBMIT_RATE_LIMIT);
  const parsed = leadSubmitSchema.safeParse(rawInput);
  if (!parsed.success)
    throw badRequest("Confira os campos obrigatórios e tente novamente.");
  if (parsed.data.website.length > 0) throw badRequest("Solicitação inválida.");
  await persistLead(parsed.data);
  return { success: true, redirectUrl: LEADS_REDIRECT_URL };
}

export async function recordLeadInterest(
  ctx: TrpcContext,
  rawInput: unknown
): Promise<{ success: true }> {
  assertRateLimit(ctx, "interest", INTEREST_RATE_LIMIT);
  const parsed = leadInterestInputSchema.safeParse(rawInput);
  if (!parsed.success) throw badRequest("Desafio inválido.");
  const db = requireDatabase();
  const day = getBrasiliaDateKey(new Date());
  const { challenge } = parsed.data;

  // Incremento otimista: só atualiza se o contador ainda tem o valor lido.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const current = await db
      .from(INTERESTS_TABLE)
      .select("id,count")
      .eq("challenge", challenge)
      .eq("day", day)
      .limit(1);
    if (current.error) throw persistenceFailure("interest.select", current.error);
    const row = current.data?.[0] as { id: number; count: number } | undefined;
    if (!row) {
      const inserted = await db
        .from(INTERESTS_TABLE)
        .insert({ challenge, day, count: 1 });
      if (!inserted.error) return { success: true };
      if (!isUniqueViolation(inserted.error))
        throw persistenceFailure("interest.insert", inserted.error);
      continue;
    }
    const updated = await db
      .from(INTERESTS_TABLE)
      .update({ count: row.count + 1 })
      .eq("id", row.id)
      .eq("count", row.count)
      .select("id");
    if (updated.error) throw persistenceFailure("interest.update", updated.error);
    if (updated.data && updated.data.length > 0) return { success: true };
  }
  throw persistenceFailure();
}

async function fetchAllPages<T>(
  load: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { code?: string } | null;
  }>,
  maxRows: number
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < maxRows) {
    const from = rows.length;
    const to = Math.min(from + PAGE_CHUNK, maxRows) - 1;
    const { data, error } = await load(from, to);
    if (error) throw persistenceFailure("select", error);
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < to - from + 1) break;
  }
  return rows;
}

async function querySummary(db: SupabaseClient) {
  const { start, end } = getBrasiliaTodayRange();
  const [totalRes, todayRes, latestRes, profileRows, interestRes] =
    await Promise.all([
      db.from(LEADS_TABLE).select("id", { count: "exact", head: true }),
      db
        .from(LEADS_TABLE)
        .select("id", { count: "exact", head: true })
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString()),
      db
        .from(LEADS_TABLE)
        .select("created_at")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1),
      fetchAllPages<{ company: string; challenge: LeadChallenge | null }>(
        (from, to) =>
          db
            .from(LEADS_TABLE)
            .select("company,challenge")
            .order("id", { ascending: true })
            .range(from, to),
        100_000
      ),
      db.from(INTERESTS_TABLE).select("challenge,count"),
    ]);
  {
    const failed =
      totalRes.error || todayRes.error || latestRes.error || interestRes.error;
    if (failed) throw persistenceFailure("summary", failed);
  }

  const challengeLeads = Object.fromEntries(
    LEAD_CHALLENGES.map(challenge => [challenge, 0])
  ) as Record<LeadChallenge, number>;
  const challengeInterests = Object.fromEntries(
    LEAD_CHALLENGES.map(challenge => [challenge, 0])
  ) as Record<LeadChallenge, number>;
  const companies = new Set<string>();
  for (const row of profileRows as Array<{
    company: string;
    challenge: LeadChallenge | null;
  }>) {
    companies.add(row.company.trim().toLowerCase());
    if (row.challenge && LEAD_CHALLENGES.includes(row.challenge))
      challengeLeads[row.challenge] += 1;
  }
  let totalInterest = 0;
  for (const row of (interestRes.data ?? []) as Array<{
    challenge: LeadChallenge;
    count: number;
  }>) {
    const value = Number(row.count ?? 0);
    totalInterest += value;
    if (LEAD_CHALLENGES.includes(row.challenge))
      challengeInterests[row.challenge] += value;
  }
  const latest = (latestRes.data?.[0] as { created_at: string } | undefined)
    ?.created_at;
  return {
    totalLeads: Number(totalRes.count ?? 0),
    todayLeads: Number(todayRes.count ?? 0),
    uniqueCompanies: companies.size,
    totalInterest,
    latestLeadAt: latest ? new Date(latest) : null,
    challengeLeads,
    challengeInterests,
  };
}

export async function listLeads(
  user: AuthUser | null | undefined,
  input: LeadListInput
) {
  requireLeadOwner(user);
  const db = requireDatabase();
  const offset = (input.page - 1) * input.limit;
  const [pageRes, summary] = await Promise.all([
    applyLeadFilters(
      db.from(LEADS_TABLE).select("*", { count: "exact" }),
      input
    )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(offset, offset + input.limit - 1),
    querySummary(db),
  ]);
  if (pageRes.error) throw persistenceFailure("list", pageRes.error);
  const rows = ((pageRes.data ?? []) as LeadDbRow[]).map(toLeadRow);
  const total = Number(pageRes.count ?? 0);
  return {
    rows,
    total,
    page: input.page,
    limit: input.limit,
    hasNext: offset + rows.length < total,
    summary,
  };
}

function neutralizeCsvValue(value: string): string {
  const withoutControls = value.replace(/[\t\r\n]/g, " ").replace(/\s+$/u, "");
  return /^[\s]*[=+\-@]/u.test(withoutControls)
    ? `'${withoutControls}`
    : withoutControls;
}

export function safeCsvField(value: unknown): string {
  const text = neutralizeCsvValue(
    value instanceof Date ? formatBrasiliaDate(value) : String(value ?? "")
  );
  const escaped = text.replace(/"/g, '""');
  return /[";\r\n]/.test(text) ? `"${escaped}"` : escaped;
}

export type LeadExportRow = {
  name: string;
  company: string;
  role: string;
  email: string;
  whatsapp: string;
  challenge: LeadChallenge | null;
  createdAt: Date;
};

export function buildLeadsCsv(rows: LeadExportRow[]): string {
  const header = [
    "Nome",
    "Empresa",
    "Cargo",
    "E-mail",
    "WhatsApp",
    "Desafio",
    "Data",
  ];
  const lines = rows.map(row =>
    [
      row.name,
      row.company,
      row.role,
      row.email,
      row.whatsapp,
      row.challenge ?? "",
      row.createdAt,
    ]
      .map(safeCsvField)
      .join(";")
  );
  return `\uFEFF${[header.map(safeCsvField).join(";"), ...lines].join("\r\n")}\r\n`;
}

export async function exportLeads(
  user: AuthUser | null | undefined,
  input: LeadExportInput
): Promise<{ csv: string; filename: string }> {
  requireLeadOwner(user);
  const db = requireDatabase();
  const dbRows = await fetchAllPages<LeadDbRow>(
    (from, to) =>
      applyLeadFilters(db.from(LEADS_TABLE).select("*"), input)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to),
    LEADS_EXPORT_MAX_ROWS + 1
  );
  if (dbRows.length > LEADS_EXPORT_MAX_ROWS) {
    throw badRequest(
      "A seleção possui mais de 10.000 contatos. Refine os filtros para exportar um arquivo completo."
    );
  }
  return {
    csv: buildLeadsCsv(dbRows.map(toLeadRow)),
    filename: LEADS_EXPORT_FILENAME,
  };
}

// Usado apenas em testes unitários; o código de produção nunca chama esta função.
export function resetLeadRateLimiterForTests(): void {
  rateBuckets.clear();
}

/**
 * Diagnóstico público e seguro: informa só se a configuração existe e o código de
 * erro do banco (sem chaves, sem dados de leads).
 */
export async function databaseHealth() {
  const db = getSupabaseAdmin();
  const config = {
    SUPABASE_URL: Boolean(process.env.SUPABASE_URL?.trim()),
    SUPABASE_SECRET_KEY: Boolean(process.env.SUPABASE_SECRET_KEY?.trim()),
    secretKeyFormat: (() => {
      const key = process.env.SUPABASE_SECRET_KEY?.trim() ?? "";
      if (!key) return "ausente";
      if (key.startsWith("sb_secret_")) return "sb_secret";
      if (key.startsWith("sb_publishable_")) return "publishable (errada)";
      if (key.startsWith("eyJ")) return "jwt legado";
      if (/^["']/.test(key)) return "começa com aspas (remova as aspas)";
      if (/^bearer\s/i.test(key)) return "começa com 'Bearer' (remova)";
      if (/\s/.test(key)) return "contém espaço ou quebra de linha";
      return `desconhecido (começa com "${key.slice(0, 3)}", ${key.length} caracteres)`;
    })(),
    urlFormat: (() => {
      const raw = process.env.SUPABASE_URL?.trim() ?? "";
      if (!raw) return "ausente";
      try {
        const url = new URL(raw);
        if (url.protocol !== "https:") return "não começa com https://";
        if (!/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname))
          return `host inesperado: ${url.hostname}`;
        if (url.pathname !== "/" && url.pathname !== "")
          return `tem caminho extra (${url.pathname}); use só https://<ref>.supabase.co`;
        return "ok";
      } catch {
        return "não é uma URL válida";
      }
    })(),
    LEADS_ADMIN_USER_ID: Boolean(process.env.LEADS_ADMIN_USER_ID?.trim()),
  };
  if (!db) return { ok: false, config, leads: "sem configuração", interests: "sem configuração" };
  const check = async (table: string) => {
    try {
      const { error, status } = await db
        .from(table)
        .select("id", { count: "exact", head: true });
      if (!error) return "ok";
      return `erro HTTP ${status} ${error.code ?? ""} ${error.message ?? ""} ${error.hint ?? ""}`.trim();
    } catch (cause) {
      return `falha de conexão: ${cause instanceof Error ? cause.message : String(cause)}`;
    }
  };
  const [leadsStatus, interestsStatus] = await Promise.all([
    check(LEADS_TABLE),
    check(INTERESTS_TABLE),
  ]);
  return {
    ok: leadsStatus === "ok" && interestsStatus === "ok",
    config,
    leads: leadsStatus,
    interests: interestsStatus,
  };
}
