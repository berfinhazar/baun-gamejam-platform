import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  active: boolean("active").default(true).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("users_email_uq").on(table.email),
  check("users_1_ck", sql`${table.email} = lower(trim(${table.email}))`),
]);

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  token: text("token").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("sessions_token_uq").on(table.token),
  index("sessions_user_id_expires_at_idx").on(table.userId, table.expiresAt),
]);

export const accounts = pgTable("accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  password: text("password"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  scope: text("scope"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("accounts_provider_id_account_id_uq").on(table.providerId, table.accountId),
  index("accounts_user_id_idx").on(table.userId),
]);

export const verifications = pgTable("verifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("verifications_identifier_idx").on(table.identifier),
]);

export const authTokens = pgTable("auth_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id),
  email: text("email"),
  purpose: text("purpose", { enum: ["email_verify", "activate", "reset", "applicant_access"] }).notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  consumedAt: timestamp("consumed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("auth_tokens_token_hash_uq").on(table.tokenHash),
  index("auth_tokens_expires_at_idx").on(table.expiresAt),
  check("auth_tokens_1_ck", sql`${table.userId} IS NOT NULL OR ${table.email} IS NOT NULL`),
  check("auth_tokens_2_ck", sql`${table.purpose} IN ('email_verify', 'activate', 'reset', 'applicant_access')`),
]);

export const systemRoles = pgTable("system_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  role: text("role", { enum: ["administrator"] }).notNull(),
}, (table) => [
  unique("system_roles_user_id_role_uq").on(table.userId, table.role),
  check("system_roles_1_ck", sql`${table.role} IN ('administrator')`),
]);

export const studentEmailDomains = pgTable("student_email_domains", {
  id: uuid("id").defaultRandom().primaryKey(),
  domain: text("domain").notNull(),
  active: boolean("active").default(true).notNull(),
}, (table) => [
  unique("student_email_domains_domain_uq").on(table.domain),
  check("student_email_domains_1_ck", sql`${table.domain} = lower(trim(${table.domain}))`),
]);

export const signInLimits = pgTable("sign_in_limits", {
  key: text("key").primaryKey(),
  hits: integer("hits").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (table) => [
  index("sign_in_limits_expires_at_idx").on(table.expiresAt),
  check("sign_in_limits_hits_ck", sql`${table.hits} > 0`),
]);
