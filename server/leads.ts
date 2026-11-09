import { createHash } from "node:crypto";
import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  gte,
  like,
  lt,
  or,
  sql,
  sum,
  type SQL,
} from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  LEAD_CHALLENGES,
  leadInterests,
  leads,
  type LeadChallenge,
  type User,
} from "../drizzle/schema";
import { getDb } from "./db";
import type { TrpcContext } from "./_core/context";

export const LEADS_REDIRECT_URL =
  "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU";
export const LEADS_CONSENT_VERSION = "black-friday-ia-2026-v1";
export const LEADS_EXPORT_FILENAME = "black-friday-ia-2026-leads.csv";
export const LEADS_EXPORT_MAX_ROWS = 10_000;

// Server-only configuration. Leave blank to deny all administrative access.
const OWNER_EMAIL_ALLOWLIST = new Set(
  (process.env.LEADS_ADMIN_EMAIL ?? "")
    .split(",")
    .map(email => email.trim().toLowerCase())
    .filter(Boolean)
);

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

function databaseUnavailable(): TRPCError {
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Não foi possível salvar ou consultar os leads agora.",
  });
}

function persistenceFailure(): TRPCError {
  return new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Não foi possível salvar ou consultar os leads agora.",
  });
}

async function requireDatabase() {
  const db = await getDb();
  if (!db) throw databaseUnavailable();
  return db;
}

function normalizeEmail(email: string | null | undefined): string {
  return typeof email === "string" ? email.trim().toLowerCase() : "";
}

export function isLeadOwner(
  user: Pick<User, "email"> | null | undefined
): boolean {
  const normalizedEmail = normalizeEmail(user?.email);
  return (
    normalizedEmail.length > 0 && OWNER_EMAIL_ALLOWLIST.has(normalizedEmail)
  );
}

export function requireLeadOwner(
  user: User | null | undefined
): asserts user is User {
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

export function getLeadAccess(user: Pick<User, "email"> | null | undefined) {
  return {
    authenticated: Boolean(user),
    authorized: isLeadOwner(user),
  } as const;
}

function getClientIp(ctx: TrpcContext): string {
  const forwarded = ctx.req.headers["x-forwarded-for"];
  const forwardedValue = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return (
    forwardedValue?.split(",")[0]?.trim() ||
    ctx.req.ip ||
    ctx.req.socket?.remoteAddress ||
    "unknown"
  );
}

function rateLimitKey(action: string, ip: string): string {
  return `${action}:${createHash("sha256").update(ip).digest("hex").slice(0, 32)}`;
}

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

function assertSubmitRateLimit(ctx: TrpcContext): void {
  if (
    !consumeRateLimit(
      rateLimitKey("submit", getClientIp(ctx)),
      SUBMIT_RATE_LIMIT
    )
  ) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Muitas tentativas. Aguarde alguns minutos e tente novamente.",
    });
  }
}

function assertInterestRateLimit(ctx: TrpcContext): void {
  if (
    !consumeRateLimit(
      rateLimitKey("interest", getClientIp(ctx)),
      INTEREST_RATE_LIMIT
    )
  ) {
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

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, character => `\\${character}`);
}

function buildLeadWhere(input: {
  search?: string;
  challenge?: LeadChallenge;
}): SQL | undefined {
  const clauses: SQL[] = [];
  if (input.challenge) clauses.push(eq(leads.challenge, input.challenge));

  const search = input.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    const searchClause = or(
      like(leads.name, pattern),
      like(leads.company, pattern),
      like(leads.role, pattern),
      like(leads.email, pattern)
    );
    if (searchClause) clauses.push(searchClause);
  }

  return clauses.length > 0 ? and(...clauses) : undefined;
}

export async function persistLead(input: LeadSubmitInput): Promise<void> {
  const db = await requireDatabase();
  const now = new Date();

  try {
    await db
      .insert(leads)
      .values({
        name: input.name,
        company: input.company,
        role: input.role,
        email: input.email,
        whatsapp: input.whatsapp,
        challenge: input.challenge,
        consent: true,
        consentVersion: LEADS_CONSENT_VERSION,
        consentedAt: now,
      })
      .onDuplicateKeyUpdate({
        set: {
          name: input.name,
          company: input.company,
          role: input.role,
          challenge: input.challenge ?? null,
          consent: true,
          consentVersion: LEADS_CONSENT_VERSION,
          consentedAt: now,
          updatedAt: now,
        },
      });
  } catch {
    throw persistenceFailure();
  }
}

export async function submitLead(
  ctx: TrpcContext,
  rawInput: unknown
): Promise<{ success: true; redirectUrl: string }> {
  assertSubmitRateLimit(ctx);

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
  assertInterestRateLimit(ctx);
  const parsed = leadInterestInputSchema.safeParse(rawInput);
  if (!parsed.success) throw badRequest("Desafio inválido.");

  const db = await requireDatabase();
  try {
    await db
      .insert(leadInterests)
      .values({
        challenge: parsed.data.challenge,
        day: getBrasiliaDateKey(new Date()),
        count: 1,
      })
      .onDuplicateKeyUpdate({
        set: {
          count: sql`${leadInterests.count} + 1`,
          updatedAt: new Date(),
        },
      });
  } catch {
    throw persistenceFailure();
  }

  return { success: true };
}

const leadRowSelection = {
  id: leads.id,
  name: leads.name,
  company: leads.company,
  role: leads.role,
  email: leads.email,
  whatsapp: leads.whatsapp,
  challenge: leads.challenge,
  consent: leads.consent,
  consentVersion: leads.consentVersion,
  consentedAt: leads.consentedAt,
  createdAt: leads.createdAt,
  updatedAt: leads.updatedAt,
};

async function querySummary(db: Awaited<ReturnType<typeof requireDatabase>>) {
  const { start, end } = getBrasiliaTodayRange();
  const [
    totalRows,
    todayRows,
    companyRows,
    interestRows,
    latestRows,
    challengeRows,
    interestChallengeRows,
  ] = await Promise.all([
    db.select({ value: count() }).from(leads),
    db
      .select({ value: count() })
      .from(leads)
      .where(and(gte(leads.createdAt, start), lt(leads.createdAt, end))),
    db.select({ value: countDistinct(leads.company) }).from(leads),
    db.select({ value: sum(leadInterests.count) }).from(leadInterests),
    db
      .select({ createdAt: leads.createdAt })
      .from(leads)
      .orderBy(desc(leads.createdAt), desc(leads.id))
      .limit(1),
    db
      .select({ challenge: leads.challenge, value: count() })
      .from(leads)
      .groupBy(leads.challenge),
    db
      .select({
        challenge: leadInterests.challenge,
        value: sum(leadInterests.count),
      })
      .from(leadInterests)
      .groupBy(leadInterests.challenge),
  ]);

  const challengeLeads = Object.fromEntries(
    LEAD_CHALLENGES.map(challenge => [challenge, 0])
  ) as Record<LeadChallenge, number>;
  const challengeInterests = Object.fromEntries(
    LEAD_CHALLENGES.map(challenge => [challenge, 0])
  ) as Record<LeadChallenge, number>;

  for (const row of challengeRows) {
    if (row.challenge) challengeLeads[row.challenge] = Number(row.value);
  }
  for (const row of interestChallengeRows) {
    challengeInterests[row.challenge] = Number(row.value ?? 0);
  }

  return {
    totalLeads: Number(totalRows[0]?.value ?? 0),
    todayLeads: Number(todayRows[0]?.value ?? 0),
    uniqueCompanies: Number(companyRows[0]?.value ?? 0),
    totalInterest: Number(interestRows[0]?.value ?? 0),
    latestLeadAt: latestRows[0]?.createdAt ?? null,
    challengeLeads,
    challengeInterests,
  };
}

export async function listLeads(
  user: User | null | undefined,
  input: LeadListInput
) {
  requireLeadOwner(user);
  const db = await requireDatabase();
  const where = buildLeadWhere(input);
  const offset = (input.page - 1) * input.limit;

  try {
    const [rows, totalRows, summary] = await Promise.all([
      db
        .select(leadRowSelection)
        .from(leads)
        .where(where)
        .orderBy(desc(leads.createdAt), desc(leads.id))
        .limit(input.limit)
        .offset(offset),
      db.select({ value: count() }).from(leads).where(where),
      querySummary(db),
    ]);
    const total = Number(totalRows[0]?.value ?? 0);

    return {
      rows,
      total,
      page: input.page,
      limit: input.limit,
      hasNext: offset + rows.length < total,
      summary,
    };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw persistenceFailure();
  }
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
  user: User | null | undefined,
  input: LeadExportInput
): Promise<{ csv: string; filename: string }> {
  requireLeadOwner(user);
  const db = await requireDatabase();
  const where = buildLeadWhere(input);

  try {
    const rows = await db
      .select(leadRowSelection)
      .from(leads)
      .where(where)
      .orderBy(desc(leads.createdAt), desc(leads.id))
      .limit(LEADS_EXPORT_MAX_ROWS + 1);
    if (rows.length > LEADS_EXPORT_MAX_ROWS) {
      throw badRequest(
        "A seleção possui mais de 10.000 contatos. Refine os filtros para exportar um arquivo completo."
      );
    }
    return { csv: buildLeadsCsv(rows), filename: LEADS_EXPORT_FILENAME };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw persistenceFailure();
  }
}

// Kept for unit tests only; production code never calls this function.
export function resetLeadRateLimiterForTests(): void {
  rateBuckets.clear();
}
