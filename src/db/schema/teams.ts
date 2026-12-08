import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { eventCategories, eventRuleVersions, events } from "./events";
import { users } from "./identity";
import { files } from "./files";

export const creativeFields = pgTable("creative_fields", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  ruleVersionId: uuid("rule_version_id").notNull(),
  label: text("label").notNull(),
  kind: text("kind", { enum: ["concept", "color", "sentence"] }).notNull(),
  required: boolean("required").default(false).notNull(),
  position: integer("position").notNull(),
  deadline: timestamp("deadline", { withTimezone: true }).notNull(),
}, (table) => [
  foreignKey({
    name: "creative_fields_rule_version_id_scope_fk",
    columns: [table.eventId, table.ruleVersionId],
    foreignColumns: [eventRuleVersions.eventId, eventRuleVersions.id],
  }),
  unique("creative_fields_scope_uq").on(table.eventId, table.id),
  unique("creative_fields_rule_version_id_position_uq").on(table.ruleVersionId, table.position),
  check("creative_fields_1_ck", sql`${table.kind} IN ('concept', 'color', 'sentence')`),
]);

export const creativeInputs = pgTable("creative_inputs", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  fieldId: uuid("field_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "creative_inputs_field_id_scope_fk",
    columns: [table.eventId, table.fieldId],
    foreignColumns: [creativeFields.eventId, creativeFields.id],
  }),
  unique("creative_inputs_field_id_user_id_uq").on(table.fieldId, table.userId),
]);

export const teamRules = pgTable("team_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  ruleVersionId: uuid("rule_version_id").notNull(),
  teamCount: integer("team_count").notNull(),
  teamSize: integer("team_size").notNull(),
}, (table) => [
  foreignKey({
    name: "team_rules_rule_version_id_scope_fk",
    columns: [table.eventId, table.ruleVersionId],
    foreignColumns: [eventRuleVersions.eventId, eventRuleVersions.id],
  }),
  unique("team_rules_scope_uq").on(table.eventId, table.id),
  unique("team_rules_rule_version_id_uq").on(table.ruleVersionId),
  check("team_rules_1_ck", sql`${table.teamCount} > 0 AND ${table.teamSize} > 0`),
]);

export const teamCategoryRules = pgTable("team_category_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamRuleId: uuid("team_rule_id").notNull(),
  categoryId: uuid("category_id").notNull(),
  perTeam: integer("per_team").notNull(),
}, (table) => [
  foreignKey({
    name: "team_category_rules_team_rule_id_scope_fk",
    columns: [table.eventId, table.teamRuleId],
    foreignColumns: [teamRules.eventId, teamRules.id],
  }),
  foreignKey({
    name: "team_category_rules_category_id_scope_fk",
    columns: [table.eventId, table.categoryId],
    foreignColumns: [eventCategories.eventId, eventCategories.id],
  }),
  unique("team_category_rules_team_rule_id_category_id_uq").on(table.teamRuleId, table.categoryId),
  check("team_category_rules_1_ck", sql`${table.perTeam} >= 0`),
]);

export const teamGenerations = pgTable("team_generations", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamRuleId: uuid("team_rule_id").notNull(),
  actorId: uuid("actor_id").references(() => users.id).notNull(),
  randomSeed: text("random_seed").notNull(),
  state: text("state", { enum: ["preview", "published", "superseded"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "team_generations_team_rule_id_scope_fk",
    columns: [table.eventId, table.teamRuleId],
    foreignColumns: [teamRules.eventId, teamRules.id],
  }),
  unique("team_generations_scope_uq").on(table.eventId, table.id),
  index("team_generations_event_id_created_at_idx").on(table.eventId, table.createdAt),
  check("team_generations_1_ck", sql`${table.state} IN ('preview', 'published', 'superseded')`),
]);

export const teams = pgTable("teams", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  generationId: uuid("generation_id").notNull(),
  slug: text("slug").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  logoId: uuid("logo_id"),
  githubUrl: text("github_url"),
}, (table) => [
  foreignKey({
    name: "teams_generation_id_scope_fk",
    columns: [table.eventId, table.generationId],
    foreignColumns: [teamGenerations.eventId, teamGenerations.id],
  }),
  foreignKey({
    name: "teams_logo_id_scope_fk",
    columns: [table.eventId, table.logoId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("teams_scope_uq").on(table.eventId, table.id),
  unique("teams_generation_id_slug_uq").on(table.generationId, table.slug),
]);

export const teamMembers = pgTable("team_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamId: uuid("team_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  categoryId: uuid("category_id").notNull(),
  roleLabel: text("role_label"),
  joinedAt: timestamp("joined_at", { withTimezone: true }),
  leftAt: timestamp("left_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "team_members_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  foreignKey({
    name: "team_members_category_id_scope_fk",
    columns: [table.eventId, table.categoryId],
    foreignColumns: [eventCategories.eventId, eventCategories.id],
  }),
  index("team_members_team_id_left_at_idx").on(table.teamId, table.leftAt),
  check("team_members_1_ck", sql`${table.leftAt} IS NULL OR (${table.joinedAt} IS NOT NULL AND ${table.leftAt} >= ${table.joinedAt})`),
  uniqueIndex("team_members_current_team_uq").on(table.teamId, table.userId).where(sql`${table.leftAt} IS NULL`),
  uniqueIndex("team_members_active_uq").on(table.eventId, table.userId)
    .where(sql`${table.joinedAt} IS NOT NULL AND ${table.leftAt} IS NULL`),
]);

export const teamChanges = pgTable("team_changes", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamId: uuid("team_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  actorId: uuid("actor_id").references(() => users.id).notNull(),
  action: text("action", { enum: ["join", "leave", "move"] }).notNull(),
  reason: text("reason").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "team_changes_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  index("team_changes_team_id_changed_at_idx").on(table.teamId, table.changedAt),
  check("team_changes_1_ck", sql`${table.action} IN ('join', 'leave', 'move')`),
]);
