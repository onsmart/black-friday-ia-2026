import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import type { AuthUser, TrpcContext } from "./context";
import { createFakeSupabase } from "./fakeSupabase";
import { getSupabaseAdmin } from "./supabase";
import {
  buildLeadsCsv,
  getLeadAccess,
  resetLeadRateLimiterForTests,
} from "./leads";

vi.mock("./supabase", () => ({ getSupabaseAdmin: vi.fn() }));
const mockedAdmin = vi.mocked(getSupabaseAdmin);

const OWNER_ID = "11111111-1111-4111-8111-111111111111";

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: OWNER_ID,
    email: "owner@example.com",
    emailConfirmed: true,
    ...overrides,
  };
}

function ctx(u: AuthUser | null, ip = "203.0.113.20"): TrpcContext {
  return {
    user: u,
    req: new Request("https://example.test/api/trpc", {
      headers: { "x-forwarded-for": ip },
    }),
  };
}

const validInput = {
  name: "Pessoa de exemplo",
  company: "Onsmart",
  role: "Diretora",
  email: " OWNER@EXAMPLE.COM ",
  whatsapp: "+55 (11) 99999-0000",
  challenge: "lideranca" as const,
  consent: true as const,
  website: "",
};

beforeEach(() => {
  vi.clearAllMocks();
  resetLeadRateLimiterForTests();
  vi.stubEnv("LEADS_ADMIN_USER_ID", OWNER_ID);
  vi.stubEnv("LEADS_ADMIN_EMAIL", "owner@example.com");
});

describe("controle de acesso do painel", () => {
  it("nega contas fora da lista sem tocar no banco", async () => {
    const caller = appRouter.createCaller(
      ctx(user({ id: "22222222-2222-4222-8222-222222222222" }))
    );
    await expect(caller.leads.list({ page: 1, limit: 50 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.leads.export({})).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mockedAdmin).not.toHaveBeenCalled();
  });

  it("exige sessão", async () => {
    const caller = appRouter.createCaller(ctx(null));
    await expect(caller.leads.list({ page: 1, limit: 50 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("autoriza só o UUID listado, com e-mail confirmado e coincidente", () => {
    expect(getLeadAccess(user())).toEqual({ authenticated: true, authorized: true });
    expect(getLeadAccess(user({ email: "  OWNER@EXAMPLE.COM " })).authorized).toBe(true);
    expect(getLeadAccess(user({ email: "outra@example.com" })).authorized).toBe(false);
    expect(getLeadAccess(user({ emailConfirmed: false })).authorized).toBe(false);
    expect(getLeadAccess(null)).toEqual({ authenticated: false, authorized: false });
  });

  it("nega todos quando LEADS_ADMIN_USER_ID está vazio", () => {
    vi.stubEnv("LEADS_ADMIN_USER_ID", "");
    expect(getLeadAccess(user()).authorized).toBe(false);
  });
});

describe("leads.submit", () => {
  it("rejeita consentimento ausente e honeypot antes de acessar o banco", async () => {
    const caller = appRouter.createCaller(ctx(null));
    await expect(caller.leads.submit({ ...validInput, consent: false } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.leads.submit({ ...validInput, website: "https://spam.invalid" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mockedAdmin).not.toHaveBeenCalled();
  });

  it("grava normalizado e devolve o redirecionamento; reenvio atualiza sem duplicar", async () => {
    const fake = createFakeSupabase();
    mockedAdmin.mockReturnValue(fake.client);
    const caller = appRouter.createCaller(ctx(null));
    const expected = { success: true, redirectUrl: "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU" };
    await expect(caller.leads.submit(validInput)).resolves.toEqual(expected);
    expect(fake.tables.bfia_leads).toHaveLength(1);
    expect(fake.tables.bfia_leads[0]).toMatchObject({
      email: "owner@example.com",
      whatsapp: "5511999990000",
      consent: true,
      consent_version: "black-friday-ia-2026-v1",
    });
    await expect(caller.leads.submit({ ...validInput, role: "CEO" })).resolves.toEqual(expected);
    expect(fake.tables.bfia_leads).toHaveLength(1);
    expect(fake.tables.bfia_leads[0].role).toBe("CEO");
  });

  it("não redireciona quando o banco não está configurado", async () => {
    mockedAdmin.mockReturnValue(null);
    const caller = appRouter.createCaller(ctx(null));
    await expect(caller.leads.submit(validInput)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});

describe("leads.interest", () => {
  it("cria e incrementa o contador diário", async () => {
    const fake = createFakeSupabase();
    mockedAdmin.mockReturnValue(fake.client);
    const caller = appRouter.createCaller(ctx(null));
    await caller.leads.interest({ challenge: "equipe" });
    await caller.leads.interest({ challenge: "equipe" });
    expect(fake.tables.bfia_lead_interests).toHaveLength(1);
    expect(fake.tables.bfia_lead_interests[0]).toMatchObject({ challenge: "equipe", count: 2 });
  });
});

describe("painel (dono)", () => {
  it("lista com resumo e exporta CSV filtrado", async () => {
    const now = new Date().toISOString();
    const base = { consent: true, consent_version: "v1", consented_at: now, created_at: now, updated_at: now };
    const fake = createFakeSupabase({
      bfia_leads: [
        { id: 1, name: "Ana", company: "Acme", role: "CEO", email: "ana@acme.com", whatsapp: "5511900000001", challenge: "equipe", ...base },
        { id: 2, name: "Bruno", company: "acme", role: "CTO", email: "bruno@acme.com", whatsapp: "5511900000002", challenge: "processos", ...base },
        { id: 3, name: "Carla", company: "Beta", role: "COO", email: "carla@beta.com", whatsapp: "5511900000003", challenge: null, ...base },
      ],
      bfia_lead_interests: [{ id: 1, challenge: "equipe", day: "2026-11-27", count: 4 }],
    });
    mockedAdmin.mockReturnValue(fake.client);
    const caller = appRouter.createCaller(ctx(user()));
    const list = await caller.leads.list({ page: 1, limit: 50 });
    expect(list.total).toBe(3);
    expect(list.rows[0].createdAt).toBeInstanceOf(Date);
    expect(list.summary).toMatchObject({ totalLeads: 3, uniqueCompanies: 2, totalInterest: 4 });
    expect(list.summary.challengeLeads.equipe).toBe(1);
    const filtered = await caller.leads.list({ page: 1, limit: 50, search: "bruno" });
    expect(filtered.rows.map(r => r.name)).toEqual(["Bruno"]);
    const exported = await caller.leads.export({ challenge: "equipe" });
    expect(exported.filename).toBe("black-friday-ia-2026-leads.csv");
    expect(exported.csv).toContain("Ana");
    expect(exported.csv).not.toContain("Bruno");
  });
});

describe("CSV", () => {
  it("usa BOM, ponto e vírgula, CRLF e neutraliza fórmulas", () => {
    const csv = buildLeadsCsv([
      {
        name: "=2+2\t",
        company: "Empresa; teste",
        role: "Cargo",
        email: "lead@example.com",
        whatsapp: "5511999990000",
        challenge: "equipe",
        createdAt: new Date("2026-11-04T12:00:00.000Z"),
      },
    ]);
    expect(csv.startsWith("\uFEFFNome;Empresa;Cargo;E-mail;WhatsApp;Desafio;Data")).toBe(true);
    expect(csv).toContain("'=2+2");
    expect(csv).toContain('"Empresa; teste"');
    expect(csv).toContain("\r\n");
  });
});
