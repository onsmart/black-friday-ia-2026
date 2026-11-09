import {
  boolean,
  date,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const LEAD_CHALLENGES = [
  "equipe",
  "lideranca",
  "processos",
  "integrado",
  "nao-sei",
] as const;

export type LeadChallenge = (typeof LEAD_CHALLENGES)[number];

export const leads = mysqlTable(
  "leads",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    company: varchar("company", { length: 160 }).notNull(),
    role: varchar("role", { length: 120 }).notNull(),
    email: varchar("email", { length: 254 }).notNull(),
    whatsapp: varchar("whatsapp", { length: 15 }).notNull(),
    challenge: mysqlEnum("challenge", [...LEAD_CHALLENGES]),
    consent: boolean("consent").notNull(),
    consentVersion: varchar("consentVersion", { length: 32 }).notNull(),
    consentedAt: timestamp("consentedAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    emailWhatsappUnique: uniqueIndex("leads_email_whatsapp_unique").on(
      table.email,
      table.whatsapp
    ),
  })
);

export type Lead = typeof leads.$inferSelect;
export type InsertLead = typeof leads.$inferInsert;

/**
 * Anonymous daily interest counters. No IP, email, or other visitor identifier
 * is persisted; the composite key only groups the campaign challenge and day.
 */
export const leadInterests = mysqlTable(
  "lead_interests",
  {
    id: int("id").autoincrement().primaryKey(),
    challenge: mysqlEnum("challenge", [...LEAD_CHALLENGES]).notNull(),
    day: date("day", { mode: "string" }).notNull(),
    count: int("count").default(0).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  table => ({
    challengeDayUnique: uniqueIndex("lead_interests_challenge_day_unique").on(
      table.challenge,
      table.day
    ),
  })
);

export type LeadInterest = typeof leadInterests.$inferSelect;
export type InsertLeadInterest = typeof leadInterests.$inferInsert;
