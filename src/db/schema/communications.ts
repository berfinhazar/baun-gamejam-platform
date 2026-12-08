import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { eventPhases, events } from "./events";
import { users } from "./identity";
import { invitations } from "./admissions";

export const emailTemplates = pgTable("email_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  key: text("key").notNull(),
  version: integer("version").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  active: boolean("active").default(false).notNull(),
}, (table) => [
  unique("email_templates_scope_uq").on(table.eventId, table.id),
  unique("email_templates_event_id_key_version_uq").on(table.eventId, table.key, table.version),
]);

export const announcements = pgTable("announcements", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  publishAt: timestamp("publish_at", { withTimezone: true }).notNull(),
  emailEnabled: boolean("email_enabled").default(false).notNull(),
  public: boolean("public").default(false).notNull(),
}, (table) => [
  unique("announcements_scope_uq").on(table.eventId, table.id),
  index("announcements_event_id_publish_at_idx").on(table.eventId, table.publishAt),
]);

export const announcementRoles = pgTable("announcement_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  announcementId: uuid("announcement_id").notNull(),
  role: text("role", { enum: ["organizer", "instructor", "assistant", "juror", "participant", "applicant"] }).notNull(),
}, (table) => [
  foreignKey({
    name: "announcement_roles_announcement_id_scope_fk",
    columns: [table.eventId, table.announcementId],
    foreignColumns: [announcements.eventId, announcements.id],
  }),
  unique("announcement_roles_announcement_id_role_uq").on(table.announcementId, table.role),
  check("announcement_roles_1_ck", sql`${table.role} IN ('organizer', 'instructor', 'assistant', 'juror', 'participant', 'applicant')`),
]);

export const notifications = pgTable("notifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  announcementId: uuid("announcement_id"),
  kind: text("kind").notNull(),
  body: text("body").notNull(),
  visibleAt: timestamp("visible_at", { withTimezone: true }).notNull(),
  readAt: timestamp("read_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "notifications_announcement_id_scope_fk",
    columns: [table.eventId, table.announcementId],
    foreignColumns: [announcements.eventId, announcements.id],
  }),
  index("notifications_user_id_visible_at_idx").on(table.userId, table.visibleAt),
]);

export const reminderRules = pgTable("reminder_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  phaseId: uuid("phase_id"),
  triggerKind: text("trigger_kind").notNull(),
  minutesBefore: integer("minutes_before").notNull(),
  enabled: boolean("enabled").default(true).notNull(),
}, (table) => [
  foreignKey({
    name: "reminder_rules_phase_id_scope_fk",
    columns: [table.eventId, table.phaseId],
    foreignColumns: [eventPhases.eventId, eventPhases.id],
  }),
  index("reminder_rules_event_id_trigger_kind_idx").on(table.eventId, table.triggerKind),
  check("reminder_rules_1_ck", sql`${table.minutesBefore} >= 0`),
]);

export const outboxMessages = pgTable("outbox_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  invitationId: uuid("invitation_id"),
  templateId: uuid("template_id"),
  recipient: text("recipient").notNull(),
  kind: text("kind").notNull(),
  dedupeKey: text("dedupe_key").notNull(),
  payload: jsonb("payload").notNull(),
  availableAt: timestamp("available_at", { withTimezone: true }).defaultNow().notNull(),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  state: text("state", { enum: ["pending", "processing", "sent", "failed"] }).notNull(),
}, (table) => [
  foreignKey({
    name: "outbox_messages_invitation_id_scope_fk",
    columns: [table.eventId, table.invitationId],
    foreignColumns: [invitations.eventId, invitations.id],
  }),
  foreignKey({
    name: "outbox_messages_template_id_scope_fk",
    columns: [table.eventId, table.templateId],
    foreignColumns: [emailTemplates.eventId, emailTemplates.id],
  }),
  unique("outbox_messages_scope_uq").on(table.eventId, table.id),
  unique("outbox_messages_dedupe_key_uq").on(table.dedupeKey),
  index("outbox_messages_state_available_at_idx").on(table.state, table.availableAt),
  check("outbox_messages_1_ck", sql`${table.state} IN ('pending', 'processing', 'sent', 'failed')`),
]);

export const emailAttempts = pgTable("email_attempts", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  messageId: uuid("message_id").notNull(),
  attempt: integer("attempt").notNull(),
  success: boolean("success").default(false).notNull(),
  providerId: text("provider_id"),
  errorCode: text("error_code"),
  attemptedAt: timestamp("attempted_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "email_attempts_message_id_scope_fk",
    columns: [table.eventId, table.messageId],
    foreignColumns: [outboxMessages.eventId, outboxMessages.id],
  }),
  unique("email_attempts_message_id_attempt_uq").on(table.messageId, table.attempt),
  check("email_attempts_1_ck", sql`${table.attempt} > 0`),
]);
