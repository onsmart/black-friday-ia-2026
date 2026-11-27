import { randomBytes } from "node:crypto";
import { get, list, put } from "@vercel/blob";
import type { LeadChallenge } from "../shared/leads.js";

/** Lead como fica gravado no armazenamento (datas em ISO 8601). */
export type StoredLead = {
  key: string;
  name: string;
  company: string;
  role: string;
  email: string;
  whatsapp: string;
  challenge: LeadChallenge | null;
  consent: boolean;
  consentVersion: string;
  consentedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type InterestEvent = { day: string; challenge: string };

export interface LeadStore {
  getLead(key: string): Promise<StoredLead | null>;
  putLead(lead: StoredLead): Promise<void>;
  listLeads(): Promise<StoredLead[]>;
  addInterest(day: string, challenge: LeadChallenge): Promise<void>;
  listInterests(): Promise<InterestEvent[]>;
}

const LEADS_PREFIX = "leads/";
const INTERESTS_PREFIX = "interests/";
const READ_CONCURRENCY = 16;

async function readJson<T>(pathname: string): Promise<T | null> {
  const result = await get(pathname, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) return null;
  return (await new Response(result.stream).json()) as T;
}

async function listAll(prefix: string): Promise<string[]> {
  const paths: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix, cursor, limit: 1000 });
    for (const blob of page.blobs) paths.push(blob.pathname);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return paths;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Armazenamento no Vercel Blob (privado). Um arquivo JSON por lead. */
export const blobStore: LeadStore = {
  async getLead(key) {
    return readJson<StoredLead>(`${LEADS_PREFIX}${key}.json`);
  },
  async putLead(lead) {
    await put(`${LEADS_PREFIX}${lead.key}.json`, JSON.stringify(lead), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      cacheControlMaxAge: 60,
    });
  },
  async listLeads() {
    const paths = await listAll(LEADS_PREFIX);
    const leads = await mapLimit(paths, READ_CONCURRENCY, path =>
      readJson<StoredLead>(path)
    );
    return leads.filter((lead): lead is StoredLead => Boolean(lead));
  },
  async addInterest(day, challenge) {
    const id = `${Date.now()}-${randomBytes(6).toString("hex")}`;
    await put(`${INTERESTS_PREFIX}${day}/${challenge}/${id}.json`, "1", {
      access: "private",
      addRandomSuffix: false,
      contentType: "application/json",
    });
  },
  async listInterests() {
    const paths = await listAll(INTERESTS_PREFIX);
    return paths
      .map(path => path.slice(INTERESTS_PREFIX.length).split("/"))
      .filter(parts => parts.length >= 3)
      .map(([day, challenge]) => ({ day, challenge }));
  },
};

let override: LeadStore | null | undefined;

/** Só para testes: injeta um armazenamento em memória (ou null = não configurado). */
export function setLeadStoreForTests(store: LeadStore | null | undefined): void {
  override = store;
}

export function getLeadStore(): LeadStore | null {
  if (override !== undefined) return override;
  return process.env.BLOB_READ_WRITE_TOKEN?.trim() ? blobStore : null;
}

/** Armazenamento em memória usado nos testes. */
export function createMemoryStore(initial: StoredLead[] = []) {
  const leads = new Map(initial.map(lead => [lead.key, { ...lead }]));
  const interests: InterestEvent[] = [];
  const store: LeadStore = {
    async getLead(key) {
      const lead = leads.get(key);
      return lead ? { ...lead } : null;
    },
    async putLead(lead) {
      leads.set(lead.key, { ...lead });
    },
    async listLeads() {
      return [...leads.values()].map(lead => ({ ...lead }));
    },
    async addInterest(day, challenge) {
      interests.push({ day, challenge });
    },
    async listInterests() {
      return [...interests];
    },
  };
  return { store, leads, interests };
}
