import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { events, themeVersions } from "./events";
import { files } from "./files";
import { payouts } from "./training";
import { teams } from "./teams";
import { users } from "./identity";

export const sponsors = pgTable("sponsors", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  url: text("url"),
  logoId: uuid("logo_id"),
  cashMinor: bigint("cash_minor", { mode: "bigint" }).notNull(),
  inKindDescription: text("in_kind_description"),
  currency: text("currency").notNull(),
}, (table) => [
  foreignKey({
    name: "sponsors_logo_id_scope_fk",
    columns: [table.eventId, table.logoId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("sponsors_scope_uq").on(table.eventId, table.id),
  unique("sponsors_event_id_name_uq").on(table.eventId, table.name),
  check("sponsors_1_ck", sql`${table.cashMinor} >= 0`),
]);

export const budgets = pgTable("budgets", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  currency: text("currency").notNull(),
  plannedMinor: bigint("planned_minor", { mode: "bigint" }).notNull(),
}, (table) => [
  unique("budgets_scope_uq").on(table.eventId, table.id),
  unique("budgets_event_id_uq").on(table.eventId),
  check("budgets_1_ck", sql`${table.plannedMinor} >= 0`),
]);

export const budgetCategories = pgTable("budget_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  budgetId: uuid("budget_id").notNull(),
  label: text("label").notNull(),
  direction: text("direction", { enum: ["income", "expense"] }).notNull(),
}, (table) => [
  foreignKey({
    name: "budget_categories_budget_id_scope_fk",
    columns: [table.eventId, table.budgetId],
    foreignColumns: [budgets.eventId, budgets.id],
  }),
  unique("budget_categories_scope_uq").on(table.eventId, table.id),
  unique("budget_categories_budget_id_direction_label_uq").on(table.budgetId, table.direction, table.label),
  check("budget_categories_1_ck", sql`${table.direction} IN ('income', 'expense')`),
]);

export const budgetEntries = pgTable("budget_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  categoryId: uuid("category_id").notNull(),
  payoutId: uuid("payout_id"),
  sponsorId: uuid("sponsor_id"),
  description: text("description").notNull(),
  amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
  bookedAt: timestamp("booked_at", { withTimezone: true }).notNull(),
}, (table) => [
  foreignKey({
    name: "budget_entries_category_id_scope_fk",
    columns: [table.eventId, table.categoryId],
    foreignColumns: [budgetCategories.eventId, budgetCategories.id],
  }),
  foreignKey({
    name: "budget_entries_payout_id_scope_fk",
    columns: [table.eventId, table.payoutId],
    foreignColumns: [payouts.eventId, payouts.id],
  }),
  foreignKey({
    name: "budget_entries_sponsor_id_scope_fk",
    columns: [table.eventId, table.sponsorId],
    foreignColumns: [sponsors.eventId, sponsors.id],
  }),
  unique("budget_entries_payout_id_uq").on(table.payoutId),
  index("budget_entries_event_id_booked_at_idx").on(table.eventId, table.bookedAt),
  check("budget_entries_1_ck", sql`${table.amountMinor} >= 0`),
]);

export const inventoryItems = pgTable("inventory_items", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  name: text("name").notNull(),
  quantity: integer("quantity").notNull(),
  description: text("description"),
}, (table) => [
  unique("inventory_items_scope_uq").on(table.eventId, table.id),
  unique("inventory_items_event_id_name_uq").on(table.eventId, table.name),
  check("inventory_items_1_ck", sql`${table.quantity} >= 0`),
]);

export const workspaces = pgTable("workspaces", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  name: text("name").notNull(),
  location: text("location").notNull(),
  capacity: integer("capacity").notNull(),
}, (table) => [
  unique("workspaces_scope_uq").on(table.eventId, table.id),
  unique("workspaces_event_id_name_uq").on(table.eventId, table.name),
  check("workspaces_1_ck", sql`${table.capacity} > 0`),
]);

export const workspaceAllocations = pgTable("workspace_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  workspaceId: uuid("workspace_id").notNull(),
  teamId: uuid("team_id").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
}, (table) => [
  foreignKey({
    name: "workspace_allocations_workspace_id_scope_fk",
    columns: [table.eventId, table.workspaceId],
    foreignColumns: [workspaces.eventId, workspaces.id],
  }),
  foreignKey({
    name: "workspace_allocations_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  index("workspace_allocations_workspace_id_starts_at_idx").on(table.workspaceId, table.startsAt),
  check("workspace_allocations_1_ck", sql`${table.endsAt} > ${table.startsAt}`),
]);

export const inventoryAllocations = pgTable("inventory_allocations", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  inventoryId: uuid("inventory_id").notNull(),
  teamId: uuid("team_id").notNull(),
  quantity: integer("quantity").notNull(),
  allocatedAt: timestamp("allocated_at", { withTimezone: true }).defaultNow().notNull(),
  returnedAt: timestamp("returned_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "inventory_allocations_inventory_id_scope_fk",
    columns: [table.eventId, table.inventoryId],
    foreignColumns: [inventoryItems.eventId, inventoryItems.id],
  }),
  foreignKey({
    name: "inventory_allocations_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  index("inventory_allocations_inventory_id_returned_at_idx").on(table.inventoryId, table.returnedAt),
  check("inventory_allocations_1_ck", sql`${table.quantity} > 0`),
]);

export const cateringPlans = pgTable("catering_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  label: text("label").notNull(),
  scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
  servings: integer("servings").notNull(),
  notes: text("notes"),
}, (table) => [
  index("catering_plans_event_id_scheduled_at_idx").on(table.eventId, table.scheduledAt),
  check("catering_plans_1_ck", sql`${table.servings} > 0`),
]);

export const organizerTasks = pgTable("organizer_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  assignedTo: uuid("assigned_to").references(() => users.id).notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  state: text("state", { enum: ["open", "in_progress", "done"] }).notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }),
}, (table) => [
  index("organizer_tasks_event_id_state_idx").on(table.eventId, table.state),
  check("organizer_tasks_1_ck", sql`${table.state} IN ('open', 'in_progress', 'done')`),
]);

export const archivePublications = pgTable("archive_publications", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  themeVersionId: uuid("theme_version_id").notNull(),
  publishedBy: uuid("published_by").references(() => users.id).notNull(),
  snapshot: jsonb("snapshot").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "archive_publications_theme_version_id_scope_fk",
    columns: [table.eventId, table.themeVersionId],
    foreignColumns: [themeVersions.eventId, themeVersions.id],
  }),
  unique("archive_publications_event_id_uq").on(table.eventId),
]);

export const retentionPolicies = pgTable("retention_policies", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  category: text("category").notNull(),
  retainDays: integer("retain_days").notNull(),
}, (table) => [
  unique("retention_policies_event_id_category_uq").on(table.eventId, table.category),
  check("retention_policies_1_ck", sql`${table.retainDays} > 0`),
]);

export const auditEntries = pgTable("audit_entries", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id),
  actorId: uuid("actor_id").references(() => users.id),
  action: text("action").notNull(),
  resourceType: text("resource_type").notNull(),
  resourceId: text("resource_id"),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  index("audit_entries_event_id_created_at_idx").on(table.eventId, table.createdAt),
]);
