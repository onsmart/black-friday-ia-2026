import { beforeEach, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { createContext, type TrpcContext } from "./context";
import { createMemoryStore, setLeadStoreForTests, type StoredLead } from "./store";
import {
  buildLeadsCsv,
  getLeadAccess,
  leadKey,
  resetLeadRateLimiterForTests,
} from "./leads";
const PASSWORD = "senha-de-teste-123";
function ctx(admin: string | null = null, ip = "203.0.113.20"): Promise<TrpcContext> {
  const headers: Record<string, string> = { "x-forwarded-for": ip };
  if (admin !== null) headers["x-admin-key"] = admin;
  return createContext(new Request("https://example.test/api/trpc", { headers }));
}
async function caller(admin: string | null = null) {
  return appRouter.createCaller(await ctx(admin));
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
  resetLeadRateLimiterForTests();
  setLeadStoreForTests(undefined);
  vi.stubEnv("LEADS_ADMIN_PASSWORD", PASSWORD);
});
describe("controle de acesso do painel", () => {
  it("nega senha errada e ausência de senha", async () => {
    const mem = createMemoryStore();
    setLeadStoreForTests(mem.store);
    await expect((await caller("errada")).leads.list({ page: 1, limit: 50 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect((await caller("errada")).leads.export({})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect((await caller(null)).leads.list({ page: 1, limit: 50 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("autoriza só a senha correta", async () => {
    expect(getLeadAccess(await ctx(PASSWORD))).toEqual({ authenticated: true, authorized: true });
    expect(getLeadAccess(await ctx(` ${PASSWORD} `)).authorized).toBe(true);
    expect(getLeadAccess(await ctx("outra"))).toEqual({ authenticated: true, authorized: false });
    expect(getLeadAccess(await ctx(null))).toEqual({ authenticated: false, authorized: false });
  });
  it("nega todos quando LEADS_ADMIN_PASSWORD está vazio", async () => {
    vi.stubEnv("LEADS_ADMIN_PASSWORD", "");
    expect(getLeadAccess(await ctx(PASSWORD)).authorized).toBe(false);
    expect(getLeadAccess(await ctx("")).authorized).toBe(false);
  });
});
describe("leads.submit", () => {
  it("rejeita consentimento ausente e honeypot sem gravar", async () => {
    const mem = createMemoryStore();
    setLeadStoreForTests(mem.store);
    const c = await caller();
    await expect(c.leads.submit({ ...validInput, consent: false } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.leads.submit({ ...validInput, website: "https://spam.invalid" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mem.leads.size).toBe(0);
  });
  it("grava normalizado e devolve o redirecionamento; reenvio atualiza sem duplicar", async () => {
    const mem = createMemoryStore();
    setLeadStoreForTests(mem.store);
    const c = await caller();
    const expected = { success: true, redirectUrl: "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU" };
    await expect(c.leads.submit(validInput)).resolves.toEqual(expected);
    expect(mem.leads.size).toBe(1);
    const first = [...mem.leads.values()][0];
    expect(first).toMatchObject({
      key: leadKey("owner@example.com", "5511999990000"),
      email: "owner@example.com",
      whatsapp: "5511999990000",
      consent: true,
      consentVersion: "black-friday-ia-2026-v1",
    });
    await expect(c.leads.submit({ ...validInput, role: "CEO" })).resolves.toEqual(expected);
    expect(mem.leads.size).toBe(1);
    const second = [...mem.leads.values()][0];
    expect(second.role).toBe("CEO");
    expect(second.createdAt).toBe(first.createdAt);
  });
  it("não redireciona quando o armazenamento não está configurado", async () => {
    setLeadStoreForTests(null);
    await expect((await caller()).leads.submit(validInput)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
  it("não redireciona quando a gravação falha", async () => {
    const mem = createMemoryStore();
    mem.store.putLead = async () => { throw new Error("falha simulada"); };
    setLeadStoreForTests(mem.store);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect((await caller()).leads.submit(validInput)).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});
describe("leads.interest", () => {
  it("registra um evento por clique", async () => {
    const mem = createMemoryStore();
    setLeadStoreForTests(mem.store);
    const c = await caller();
    await c.leads.interest({ challenge: "equipe" });
    await c.leads.interest({ challenge: "equipe" });
    expect(mem.interests).toHaveLength(2);
    expect(mem.interests[0].challenge).toBe("equipe");
  });
});
describe("painel (dono)", () => {
  it("lista com resumo e exporta CSV filtrado", async () => {
    const t = (offset: number) => new Date(Date.now() - offset * 1000).toISOString();
    const lead = (key: string, name: string, company: string, email: string, challenge: StoredLead["challenge"], at: string): StoredLead => ({
      key, name, company, role: "CEO", email, whatsapp: "5511900000000", challenge,
      consent: true, consentVersion: "v1", consentedAt: at, createdAt: at, updatedAt: at,
    });
    const mem = createMemoryStore([
      lead("a", "Ana", "Acme", "ana@acme.com", "equipe", t(30)),
      lead("b", "Bruno", "acme", "bruno@acme.com", "processos", t(20)),
      lead("c", "Carla", "Beta", "carla@beta.com", null, t(10)),
    ]);
    setLeadStoreForTests(mem.store);
    await mem.store.addInterest("2026-11-27", "equipe");
    const c = await caller(PASSWORD);
    const list = await c.leads.list({ page: 1, limit: 50 });
    expect(list.total).toBe(3);
    expect(list.rows.map(r => r.name)).toEqual(["Carla", "Bruno", "Ana"]);
    expect(list.rows[0].id).toBe(3);
    expect(list.rows[0].createdAt).toBeInstanceOf(Date);
    expect(list.summary).toMatchObject({ totalLeads: 3, uniqueCompanies: 2, totalInterest: 1 });
    expect(list.summary.challengeLeads.equipe).toBe(1);
    const filtered = await c.leads.list({ page: 1, limit: 50, search: "bruno" });
    expect(filtered.rows.map(r => r.name)).toEqual(["Bruno"]);
    const exported = await c.leads.export({ challenge: "equipe" });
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
