import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { LEAD_CHALLENGES, type LeadChallenge } from "../shared/leads.js";
import type { TrpcContext } from "./context.js";
import { getLeadStore, type LeadStore, type StoredLead } from "./store.js";
export type { LeadChallenge };
export const LEADS_REDIRECT_URL =
  "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU";
export const LEADS_CONSENT_VERSION = "black-friday-ia-2026-v1";
export const LEADS_EXPORT_FILENAME = "black-friday-ia-2026-leads.csv";
export const LEADS_EXPORT_MAX_ROWS = 10_000;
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
// Registra no log da função (Vercel > Logs) o motivo da falha, sem dados do lead.
function persistenceFailure(where: string, cause?: unknown): TRPCError {
  console.error(
    `[leads] falha em ${where}:`,
    cause instanceof Error ? `${cause.name} ${cause.message}` : String(cause ?? "sem detalhe")
  );
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Não foi possível salvar ou consultar os leads agora.",
  });
}
function requireStore(): LeadStore {
  const store = getLeadStore();
  if (!store) throw persistenceFailure("config", "BLOB_READ_WRITE_TOKEN ausente");
  return store;
}
async function attempt<T>(where: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (cause) {
    if (cause instanceof TRPCError) throw cause;
    throw persistenceFailure(where, cause);
  }
}
// ---------------------------------------------------------------------------
// Autorização do painel: senha única definida em LEADS_ADMIN_PASSWORD (Vercel).
// Sem a variável, todo acesso administrativo é negado.
// ---------------------------------------------------------------------------
type AdminCtx = Pick<TrpcContext, "isAdmin" | "triedAdmin">;
export function requireLeadOwner(ctx: AdminCtx): void {
  if (ctx.isAdmin) return;
  throw new TRPCError({
    code: ctx.triedAdmin ? "FORBIDDEN" : "UNAUTHORIZED",
    message: ctx.triedAdmin
      ? "Senha incorreta."
      : "Informe a senha para acessar o painel.",
  });
}
export function getLeadAccess(ctx: AdminCtx) {
  return { authenticated: ctx.triedAdmin, authorized: ctx.isAdmin } as const;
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


function getBrasiliaDateKey(dateValue: Date): string {
  const parts = getTimeZoneParts(dateValue);
  return [
    parts.year,
    String(parts.month).padStart(2, "0"),
    String(parts.day).padStart(2, "0"),
  ].join("-");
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
/** Chave estável por pessoa (e-mail + WhatsApp): reenvio atualiza sem duplicar. */
export function leadKey(email: string, whatsapp: string): string {
  return createHash("sha256")
    .update(`${email}|${whatsapp}`)
    .digest("hex")
    .slice(0, 32);
}
function sortNewestFirst(leads: StoredLead[]): StoredLead[] {
  return [...leads].sort((a, b) =>
    a.createdAt === b.createdAt
      ? b.key.localeCompare(a.key)
      : b.createdAt.localeCompare(a.createdAt)
  );
}
function toLeadRows(leads: StoredLead[]): LeadRow[] {
  // id = ordem de chegada (1 = primeiro lead), estável entre listagens.
  const oldestFirst = [...leads].sort((a, b) =>
    a.createdAt === b.createdAt
      ? a.key.localeCompare(b.key)
      : a.createdAt.localeCompare(b.createdAt)
  );
  const ids = new Map(oldestFirst.map((lead, index) => [lead.key, index + 1]));
  return sortNewestFirst(leads).map(lead => ({
    id: ids.get(lead.key) ?? 0,
    name: lead.name,
    company: lead.company,
    role: lead.role,
    email: lead.email,
    whatsapp: lead.whatsapp,
    challenge: lead.challenge,
    consent: lead.consent,
    consentVersion: lead.consentVersion,
    consentedAt: new Date(lead.consentedAt),
    createdAt: new Date(lead.createdAt),
    updatedAt: new Date(lead.updatedAt),
  }));
}
function filterLeads(
  rows: LeadRow[],
  input: { search?: string; challenge?: LeadChallenge }
): LeadRow[] {
  const search = (input.search ?? "").trim().toLowerCase();
  return rows.filter(row => {
    if (input.challenge && row.challenge !== input.challenge) return false;
    if (!search) return true;
    return [row.name, row.company, row.role, row.email, row.whatsapp].some(
      value => value.toLowerCase().includes(search)
    );
  });
}
export async function persistLead(input: LeadSubmitInput): Promise<void> {
  const store = requireStore();
  const now = new Date().toISOString();
  const key = leadKey(input.email, input.whatsapp);
  const existing = await attempt("lead.get", () => store.getLead(key));
  const lead: StoredLead = {
    key,
    name: input.name,
    company: input.company,
    role: input.role,
    email: input.email,
    whatsapp: input.whatsapp,
    challenge: input.challenge ?? null,
    consent: true,
    consentVersion: LEADS_CONSENT_VERSION,
    consentedAt: now,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await attempt("lead.put", () => store.putLead(lead));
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
  const store = requireStore();
  const day = getBrasiliaDateKey(new Date());
  await attempt("interest.put", () =>
    store.addInterest(day, parsed.data.challenge)
  );
  return { success: true };
}
async function loadAll(store: LeadStore) {
  const [leads, interests] = await attempt("list", () =>
    Promise.all([store.listLeads(), store.listInterests()])
  );
  return { rows: toLeadRows(leads), interests };
}
function buildSummary(
  rows: LeadRow[],
  interests: Array<{ day: string; challenge: string }>
) {
  const today = getBrasiliaDateKey(new Date());
  const challengeLeads = Object.fromEntries(
    LEAD_CHALLENGES.map(challenge => [challenge, 0])
  ) as Record<LeadChallenge, number>;
  const challengeInterests = Object.fromEntries(
    LEAD_CHALLENGES.map(challenge => [challenge, 0])
  ) as Record<LeadChallenge, number>;
  const companies = new Set<string>();
  let todayLeads = 0;
  for (const row of rows) {
    companies.add(row.company.trim().toLowerCase());
    if (row.challenge && LEAD_CHALLENGES.includes(row.challenge))
      challengeLeads[row.challenge] += 1;
    if (getBrasiliaDateKey(row.createdAt) === today) todayLeads += 1;
  }
  for (const event of interests) {
    if (LEAD_CHALLENGES.includes(event.challenge as LeadChallenge))
      challengeInterests[event.challenge as LeadChallenge] += 1;
  }
  return {
    totalLeads: rows.length,
    todayLeads,
    uniqueCompanies: companies.size,
    totalInterest: interests.length,
    latestLeadAt: rows[0]?.createdAt ?? null,
    challengeLeads,
    challengeInterests,
  };
}
export async function listLeads(ctx: AdminCtx, input: LeadListInput) {
  requireLeadOwner(ctx);
  const store = requireStore();
  const { rows: all, interests } = await loadAll(store);
  const filtered = filterLeads(all, input);
  const offset = (input.page - 1) * input.limit;
  const rows = filtered.slice(offset, offset + input.limit);
  return {
    rows,
    total: filtered.length,
    page: input.page,
    limit: input.limit,
    hasNext: offset + rows.length < filtered.length,
    summary: buildSummary(all, interests),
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
  ctx: AdminCtx,
  input: LeadExportInput
): Promise<{ csv: string; filename: string }> {
  requireLeadOwner(ctx);
  const store = requireStore();
  const { rows } = await loadAll(store);
  const filtered = filterLeads(rows, input);
  if (filtered.length > LEADS_EXPORT_MAX_ROWS) {
    throw badRequest(
      "A seleção possui mais de 10.000 contatos. Refine os filtros para exportar um arquivo completo."
    );
  }
  return { csv: buildLeadsCsv(filtered), filename: LEADS_EXPORT_FILENAME };
}
// Usado apenas em testes unitários; o código de produção nunca chama esta função.
export function resetLeadRateLimiterForTests(): void {
  rateBuckets.clear();
}
/**
 * Diagnóstico público e seguro: informa só se a configuração existe e se o
 * armazenamento responde (sem chaves, sem dados de leads).
 */
export async function storageHealth() {
  const config = {
    BLOB_READ_WRITE_TOKEN: Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim()),
    LEADS_ADMIN_PASSWORD: Boolean(process.env.LEADS_ADMIN_PASSWORD?.trim()),
  };
  const store = getLeadStore();
  if (!store) return { ok: false, config, storage: "sem configuração" };
  try {
    await store.listInterests();
    return { ok: true, config, storage: "ok" };
  } catch (cause) {
    return {
      ok: false,
      config,
      storage: `erro: ${cause instanceof Error ? cause.message : String(cause)}`,
    };
  }
}
