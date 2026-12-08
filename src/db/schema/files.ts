import { sql } from "drizzle-orm";
import { bigint, check, index, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { events } from "./events";
import { users } from "./identity";

export const files = pgTable("files", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  ownerId: uuid("owner_id").references(() => users.id),
  storageKey: text("storage_key").notNull(),
  originalName: text("original_name").notNull(),
  mimeType: text("mime_type").notNull(),
  bytes: bigint("bytes", { mode: "bigint" }).notNull(),
  sha256: text("sha256").notNull(),
  access: text("access", { enum: ["private", "event", "public", "games"] }).notNull(),
  scanState: text("scan_state", { enum: ["pending", "clean", "rejected"] }).notNull(),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
}, (table) => [
  unique("files_scope_uq").on(table.eventId, table.id),
  unique("files_storage_key_uq").on(table.storageKey),
  index("files_event_id_scan_state_idx").on(table.eventId, table.scanState),
  check("files_1_ck", sql`${table.bytes} > 0`),
  check("files_2_ck", sql`${table.access} IN ('private', 'event', 'public', 'games')`),
  check("files_3_ck", sql`${table.scanState} IN ('pending', 'clean', 'rejected')`),
]);

export const storageQuotas = pgTable("storage_quotas", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  maxBytes: bigint("max_bytes", { mode: "bigint" }).notNull(),
  usedBytes: bigint("used_bytes", { mode: "bigint" }).notNull(),
}, (table) => [
  unique("storage_quotas_event_id_uq").on(table.eventId),
  check("storage_quotas_1_ck", sql`${table.usedBytes} BETWEEN 0 AND ${table.maxBytes}`),
]);
