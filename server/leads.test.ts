import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { getDb } from "./db";
import {
  buildLeadsCsv,
  getLeadAccess,
  resetLeadRateLimiterForTests,
} from "./leads";
import type { User } from "../drizzle/schema";

vi.hoisted(() => {
  process.env.LEADS_ADMIN_EMAIL = "owner@example.com";
});

vi.mock("./db", () => ({
  getDb: vi.fn(),
}));

const mockedGetDb = vi.mocked(getDb);

type FakeDb = {
  insert: ReturnType<typeof vi.fn>;
};

function createFakeDb(
  onDuplicateKeyUpdate = vi.fn().mockResolvedValue(undefined)
): FakeDb & {
  values: ReturnType<typeof vi.fn>;
  onDuplicateKeyUpdate: ReturnType<typeof vi.fn>;
} {
  const values = vi.fn().mockReturnValue({ onDuplicateKeyUpdate });
  const insert = vi.fn().mockReturnValue({ values });
  return { insert, values, onDuplicateKeyUpdate };
}

function createUser(email: string, role: "user" | "admin" = "user"): User {
  const now = new Date();
  return {
    id: 1,
    openId: "manus-user",
    name: "Conta de teste",
    email,
    loginMethod: "manus",
    role,
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
}

function createContext(user: User | null, ip = "203.0.113.20"): TrpcContext {
  return {
    user,
    req: {
      headers: { "x-forwarded-for": ip },
      ip,
      socket: { remoteAddress: ip },
    } as unknown as TrpcContext["req"],
    res: {} as TrpcContext["res"],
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

describe("leads access control", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLeadRateLimiterForTests();
  });

  it("fails closed for an authenticated account outside the email allowlist", async () => {
    const caller = appRouter.createCaller(
      createContext(createUser("other@example.com", "admin"))
    );

    await expect(
      caller.leads.list({ page: 1, limit: 50 })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.leads.export({})).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(mockedGetDb).not.toHaveBeenCalled();
  });

  it("authorizes only the normalized owner email, independent of generic role", () => {
    expect(getLeadAccess(createUser("  OWNER@EXAMPLE.COM  "))).toEqual({
      authenticated: true,
      authorized: true,
    });
    expect(getLeadAccess(createUser("owner@example.com", "user"))).toEqual({
      authenticated: true,
      authorized: true,
    });
    expect(getLeadAccess(null)).toEqual({
      authenticated: false,
      authorized: false,
    });
  });
});

describe("leads.submit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLeadRateLimiterForTests();
  });

  it("rejects invalid consent and honeypot input before database access", async () => {
    const fakeDb = createFakeDb();
    mockedGetDb.mockResolvedValue(fakeDb as never);
    const caller = appRouter.createCaller(createContext(null));

    await expect(
      caller.leads.submit({ ...validInput, consent: false } as never)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.leads.submit({ ...validInput, website: "https://spam.invalid" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mockedGetDb).not.toHaveBeenCalled();
  });

  it("returns the redirect only after the idempotent insert has resolved", async () => {
    let resolveInsert!: () => void;
    const insertDone = new Promise<void>(resolve => {
      resolveInsert = resolve;
    });
    const onDuplicateKeyUpdate = vi.fn(() => insertDone);
    const fakeDb = createFakeDb(onDuplicateKeyUpdate);
    mockedGetDb.mockResolvedValue(fakeDb as never);
    const caller = appRouter.createCaller(createContext(null));

    let settled = false;
    const resultPromise = caller.leads.submit(validInput).then(result => {
      settled = true;
      return result;
    });

    await vi.waitFor(() => expect(onDuplicateKeyUpdate).toHaveBeenCalledOnce());
    expect(settled).toBe(false);
    expect(fakeDb.values).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "owner@example.com",
        whatsapp: "5511999990000",
        consent: true,
      })
    );

    resolveInsert();
    await expect(resultPromise).resolves.toEqual({
      success: true,
      redirectUrl: "https://chat.whatsapp.com/Fbtxj8pSOa74rTPJlRAbEU",
    });
  });
});

describe("lead CSV export helpers", () => {
  it("uses BOM/semicolon/CRLF and neutralizes formula-like values", () => {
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

    expect(
      csv.startsWith("\uFEFFNome;Empresa;Cargo;E-mail;WhatsApp;Desafio;Data")
    ).toBe(true);
    expect(csv).toContain("'=2+2");
    expect(csv).toContain('"Empresa; teste"');
    expect(csv).toContain("\r\n");
  });
});
