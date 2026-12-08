import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { events } from "./events";
import { users } from "./identity";
import { teams } from "./teams";
import { files } from "./files";

export const jamSettings = pgTable("jam_settings", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  theme: text("theme").notNull(),
  revealAt: timestamp("reveal_at", { withTimezone: true }).notNull(),
  deadline: timestamp("deadline", { withTimezone: true }).notNull(),
  rules: text("rules").notNull(),
}, (table) => [
  unique("jam_settings_scope_uq").on(table.eventId, table.id),
  unique("jam_settings_event_id_uq").on(table.eventId),
  check("jam_settings_1_ck", sql`${table.deadline} > ${table.revealAt}`),
]);

export const jamDeadlineChanges = pgTable("jam_deadline_changes", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  jamId: uuid("jam_id").notNull(),
  actorId: uuid("actor_id").references(() => users.id).notNull(),
  previousDeadline: timestamp("previous_deadline", { withTimezone: true }).notNull(),
  newDeadline: timestamp("new_deadline", { withTimezone: true }).notNull(),
  reason: text("reason").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "jam_deadline_changes_jam_id_scope_fk",
    columns: [table.eventId, table.jamId],
    foreignColumns: [jamSettings.eventId, jamSettings.id],
  }),
]);

export const teamTasks = pgTable("team_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamId: uuid("team_id").notNull(),
  assignedTo: uuid("assigned_to").references(() => users.id),
  title: text("title").notNull(),
  description: text("description").notNull(),
  status: text("status", { enum: ["open", "in_progress", "done"] }).notNull(),
  dueAt: timestamp("due_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "team_tasks_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  index("team_tasks_team_id_status_idx").on(table.teamId, table.status),
  check("team_tasks_1_ck", sql`${table.status} IN ('open', 'in_progress', 'done')`),
]);

export const devlogPosts = pgTable("devlog_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamId: uuid("team_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "devlog_posts_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  index("devlog_posts_team_id_created_at_idx").on(table.teamId, table.createdAt),
]);

export const supportRequests = pgTable("support_requests", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamId: uuid("team_id").notNull(),
  requesterId: uuid("requester_id").references(() => users.id).notNull(),
  responderId: uuid("responder_id").references(() => users.id),
  subject: text("subject").notNull(),
  status: text("status", { enum: ["open", "in_progress", "resolved"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "support_requests_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  unique("support_requests_scope_uq").on(table.eventId, table.id),
  index("support_requests_event_id_status_idx").on(table.eventId, table.status),
  check("support_requests_1_ck", sql`${table.status} IN ('open', 'in_progress', 'resolved')`),
]);

export const supportMessages = pgTable("support_messages", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  requestId: uuid("request_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "support_messages_request_id_scope_fk",
    columns: [table.eventId, table.requestId],
    foreignColumns: [supportRequests.eventId, supportRequests.id],
  }),
  index("support_messages_request_id_created_at_idx").on(table.requestId, table.createdAt),
]);

export const games = pgTable("games", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  teamId: uuid("team_id").notNull(),
  slug: text("slug").notNull(),
  title: text("title").notNull(),
}, (table) => [
  foreignKey({
    name: "games_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  unique("games_scope_uq").on(table.eventId, table.id),
  unique("games_event_id_slug_uq").on(table.eventId, table.slug),
  index("games_team_id_idx").on(table.teamId),
]);

export const submissions = pgTable("submissions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  gameId: uuid("game_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  version: integer("version").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  genre: text("genre").notNull(),
  engine: text("engine").notNull(),
  instructions: text("instructions").notNull(),
  githubUrl: text("github_url"),
  downloadUrl: text("download_url"),
  videoUrl: text("video_url"),
  coverId: uuid("cover_id"),
  artifactId: uuid("artifact_id"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "submissions_game_id_scope_fk",
    columns: [table.eventId, table.gameId],
    foreignColumns: [games.eventId, games.id],
  }),
  foreignKey({
    name: "submissions_cover_id_scope_fk",
    columns: [table.eventId, table.coverId],
    foreignColumns: [files.eventId, files.id],
  }),
  foreignKey({
    name: "submissions_artifact_id_scope_fk",
    columns: [table.eventId, table.artifactId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("submissions_scope_uq").on(table.eventId, table.id),
  unique("submissions_game_id_version_uq").on(table.gameId, table.version),
  index("submissions_event_id_submitted_at_idx").on(table.eventId, table.submittedAt),
  unique("submissions_game_id_id_uq").on(table.gameId, table.id),
  check("submissions_1_ck", sql`${table.version} > 0`),
]);

export const submissionAssets = pgTable("submission_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  submissionId: uuid("submission_id").notNull(),
  fileId: uuid("file_id").notNull(),
  kind: text("kind", { enum: ["screenshot", "video", "source", "other"] }).notNull(),
  position: integer("position").notNull(),
}, (table) => [
  foreignKey({
    name: "submission_assets_submission_id_scope_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissions.eventId, submissions.id],
  }),
  foreignKey({
    name: "submission_assets_file_id_scope_fk",
    columns: [table.eventId, table.fileId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("submission_assets_submission_id_kind_position_uq").on(table.submissionId, table.kind, table.position),
  check("submission_assets_1_ck", sql`${table.kind} IN ('screenshot', 'video', 'source', 'other')`),
]);

export const submissionMembers = pgTable("submission_members", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  submissionId: uuid("submission_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  publicName: text("public_name").notNull(),
  contribution: text("contribution").notNull(),
}, (table) => [
  foreignKey({
    name: "submission_members_submission_id_scope_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissions.eventId, submissions.id],
  }),
  unique("submission_members_submission_id_user_id_uq").on(table.submissionId, table.userId),
]);

export const submissionTechnologies = pgTable("submission_technologies", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  submissionId: uuid("submission_id").notNull(),
  name: text("name").notNull(),
}, (table) => [
  foreignKey({
    name: "submission_technologies_submission_id_scope_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissions.eventId, submissions.id],
  }),
  unique("submission_technologies_submission_id_name_uq").on(table.submissionId, table.name),
]);

export const jurySelections = pgTable("jury_selections", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  gameId: uuid("game_id").notNull(),
  submissionId: uuid("submission_id").notNull(),
  selectedBy: uuid("selected_by").references(() => users.id).notNull(),
  selectedAt: timestamp("selected_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "jury_selections_game_id_scope_fk",
    columns: [table.eventId, table.gameId],
    foreignColumns: [games.eventId, games.id],
  }),
  foreignKey({
    name: "jury_selections_submission_id_scope_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissions.eventId, submissions.id],
  }),
  unique("jury_selections_scope_uq").on(table.eventId, table.id),
  unique("jury_selections_game_id_uq").on(table.gameId),
  foreignKey({
    name: "jury_selections_submission_id_parent_fk",
    columns: [table.gameId, table.submissionId],
    foreignColumns: [submissions.gameId, submissions.id],
  }),
]);

export const gamePublications = pgTable("game_publications", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  gameId: uuid("game_id").notNull(),
  submissionId: uuid("submission_id").notNull(),
  approvedBy: uuid("approved_by").references(() => users.id).notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
  gameEntryPath: text("game_entry_path"),
}, (table) => [
  foreignKey({
    name: "game_publications_game_id_scope_fk",
    columns: [table.eventId, table.gameId],
    foreignColumns: [games.eventId, games.id],
  }),
  foreignKey({
    name: "game_publications_submission_id_scope_fk",
    columns: [table.eventId, table.submissionId],
    foreignColumns: [submissions.eventId, submissions.id],
  }),
  unique("game_publications_game_id_uq").on(table.gameId),
  foreignKey({
    name: "game_publications_submission_id_parent_fk",
    columns: [table.gameId, table.submissionId],
    foreignColumns: [submissions.gameId, submissions.id],
  }),
]);
