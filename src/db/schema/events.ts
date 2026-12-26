import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, numeric, pgTable, text, timestamp, type AnyPgColumn, unique, uuid } from "drizzle-orm/pg-core";
import { users } from "./identity";

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
  year: integer("year").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),
  contactEmail: text("contact_email").notNull(),
  rules: text("rules").notNull(),
  timezone: text("timezone").notNull(),
  status: text("status", { enum: ["draft", "published", "archived"] }).notNull(),
  selectionFinalizedAt: timestamp("selection_finalized_at", { withTimezone: true }),
  selectionFinalizedBy: uuid("selection_finalized_by").references(() => users.id),
  copiedFromId: uuid("copied_from_id").references((): AnyPgColumn => events.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  unique("events_slug_uq").on(table.slug),
  index("events_status_year_idx").on(table.status, table.year),
  check("events_1_ck", sql`${table.status} IN ('draft', 'published', 'archived')`),
]);

export const eventRoles = pgTable("event_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  role: text("role", { enum: ["organizer", "instructor", "assistant", "juror", "participant", "applicant"] }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (table) => [
  unique("event_roles_event_id_user_id_role_uq").on(table.eventId, table.userId, table.role),
  index("event_roles_user_id_event_id_idx").on(table.userId, table.eventId),
  check("event_roles_1_ck", sql`${table.role} IN ('organizer', 'instructor', 'assistant', 'juror', 'participant', 'applicant')`),
]);

export const eventPhases = pgTable("event_phases", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  kind: text("kind", { enum: ["application", "training", "jam", "results"] }).notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  visible: boolean("visible").default(false).notNull(),
}, (table) => [
  unique("event_phases_scope_uq").on(table.eventId, table.id),
  unique("event_phases_event_id_kind_uq").on(table.eventId, table.kind),
  check("event_phases_1_ck", sql`${table.endsAt} > ${table.startsAt}`),
  check("event_phases_2_ck", sql`${table.kind} IN ('application', 'training', 'jam', 'results')`),
]);

export const eventCategories = pgTable("event_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  code: text("code").notNull(),
  label: text("label").notNull(),
  capacity: integer("capacity").notNull(),
}, (table) => [
  unique("event_categories_scope_uq").on(table.eventId, table.id),
  unique("event_categories_event_id_code_uq").on(table.eventId, table.code),
  check("event_categories_1_ck", sql`${table.capacity} >= 0`),
]);

export const eventRuleVersions = pgTable("event_rule_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  version: integer("version").notNull(),
  attendanceThreshold: numeric("attendance_threshold", { precision: 12, scale: 4 }).notNull(),
  inviteHours: integer("invite_hours").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  unique("event_rule_versions_scope_uq").on(table.eventId, table.id),
  unique("event_rule_versions_event_id_version_uq").on(table.eventId, table.version),
  check("event_rule_versions_1_ck", sql`${table.version} > 0`),
  check("event_rule_versions_2_ck", sql`${table.attendanceThreshold} BETWEEN 0 AND 100`),
  check("event_rule_versions_3_ck", sql`${table.inviteHours} > 0`),
]);

export const themeVersions = pgTable("theme_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  version: integer("version").notNull(),
  label: text("label").notNull(),
  logoKey: text("logo_key"),
  coverKey: text("cover_key"),
  backgroundKey: text("background_key"),
  palette: jsonb("palette").notNull(),
  fontKey: text("font_key").notNull(),
  homepageLayout: jsonb("homepage_layout").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  unique("theme_versions_scope_uq").on(table.eventId, table.id),
  unique("theme_versions_event_id_version_uq").on(table.eventId, table.version),
  check("theme_versions_1_ck", sql`${table.version} > 0`),
]);

export const eventThemePublications = pgTable("event_theme_publications", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  themeVersionId: uuid("theme_version_id").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "event_theme_publications_theme_version_id_scope_fk",
    columns: [table.eventId, table.themeVersionId],
    foreignColumns: [themeVersions.eventId, themeVersions.id],
  }),
  unique("event_theme_publications_event_id_uq").on(table.eventId),
]);

export const eventFaqs = pgTable("event_faqs", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  question: text("question").notNull(),
  answer: text("answer").notNull(),
  position: integer("position").notNull(),
}, (table) => [
  unique("event_faqs_event_id_position_uq").on(table.eventId, table.position),
]);

export const eventPeople = pgTable("event_people", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  roleLabel: text("role_label").notNull(),
  publicName: text("public_name").notNull(),
  bio: text("bio"),
  photoKey: text("photo_key"),
  position: integer("position").notNull(),
}, (table) => [
  unique("event_people_event_id_user_id_role_label_uq").on(table.eventId, table.userId, table.roleLabel),
]);
