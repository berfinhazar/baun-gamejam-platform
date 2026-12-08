import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, jsonb, numeric, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { events } from "./events";
import { users } from "./identity";
import { files } from "./files";
import { teams } from "./teams";
import { awardResults } from "./judging";

export const mediaAlbums = pgTable("media_albums", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  name: text("name").notNull(),
  description: text("description"),
  visibility: text("visibility", { enum: ["public", "event"] }).notNull(),
}, (table) => [
  unique("media_albums_scope_uq").on(table.eventId, table.id),
  unique("media_albums_event_id_name_uq").on(table.eventId, table.name),
  check("media_albums_1_ck", sql`${table.visibility} IN ('public', 'event')`),
]);

export const mediaPosts = pgTable("media_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  albumId: uuid("album_id"),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  caption: text("caption").notNull(),
  visibility: text("visibility", { enum: ["public", "event"] }).notNull(),
  state: text("state", { enum: ["pending", "published", "hidden"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "media_posts_album_id_scope_fk",
    columns: [table.eventId, table.albumId],
    foreignColumns: [mediaAlbums.eventId, mediaAlbums.id],
  }),
  unique("media_posts_scope_uq").on(table.eventId, table.id),
  index("media_posts_event_id_state_created_at_idx").on(table.eventId, table.state, table.createdAt),
  check("media_posts_1_ck", sql`${table.visibility} IN ('public', 'event')`),
  check("media_posts_2_ck", sql`${table.state} IN ('pending', 'published', 'hidden')`),
]);

export const mediaAssets = pgTable("media_assets", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  postId: uuid("post_id").notNull(),
  fileId: uuid("file_id").notNull(),
  position: integer("position").notNull(),
}, (table) => [
  foreignKey({
    name: "media_assets_post_id_scope_fk",
    columns: [table.eventId, table.postId],
    foreignColumns: [mediaPosts.eventId, mediaPosts.id],
  }),
  foreignKey({
    name: "media_assets_file_id_scope_fk",
    columns: [table.eventId, table.fileId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("media_assets_post_id_position_uq").on(table.postId, table.position),
]);

export const mediaLikes = pgTable("media_likes", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  postId: uuid("post_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
}, (table) => [
  foreignKey({
    name: "media_likes_post_id_scope_fk",
    columns: [table.eventId, table.postId],
    foreignColumns: [mediaPosts.eventId, mediaPosts.id],
  }),
  unique("media_likes_post_id_user_id_uq").on(table.postId, table.userId),
]);

export const mediaComments = pgTable("media_comments", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  postId: uuid("post_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  body: text("body").notNull(),
  hidden: boolean("hidden").default(false).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "media_comments_post_id_scope_fk",
    columns: [table.eventId, table.postId],
    foreignColumns: [mediaPosts.eventId, mediaPosts.id],
  }),
  unique("media_comments_scope_uq").on(table.eventId, table.id),
  index("media_comments_post_id_created_at_idx").on(table.postId, table.createdAt),
  unique("media_comments_post_id_id_uq").on(table.postId, table.id),
]);

export const mediaTags = pgTable("media_tags", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  postId: uuid("post_id").notNull(),
  userId: uuid("user_id").references(() => users.id),
  teamId: uuid("team_id"),
}, (table) => [
  foreignKey({
    name: "media_tags_post_id_scope_fk",
    columns: [table.eventId, table.postId],
    foreignColumns: [mediaPosts.eventId, mediaPosts.id],
  }),
  foreignKey({
    name: "media_tags_team_id_scope_fk",
    columns: [table.eventId, table.teamId],
    foreignColumns: [teams.eventId, teams.id],
  }),
  unique("media_tags_post_id_user_id_uq").on(table.postId, table.userId),
  unique("media_tags_post_id_team_id_uq").on(table.postId, table.teamId),
  check("media_tags_1_ck", sql`(${table.userId} IS NULL) <> (${table.teamId} IS NULL)`),
]);

export const mediaReports = pgTable("media_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  postId: uuid("post_id").notNull(),
  commentId: uuid("comment_id"),
  reporterId: uuid("reporter_id").references(() => users.id).notNull(),
  reason: text("reason").notNull(),
  status: text("status", { enum: ["open", "dismissed", "actioned"] }).notNull(),
  moderatorId: uuid("moderator_id").references(() => users.id),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "media_reports_post_id_scope_fk",
    columns: [table.eventId, table.postId],
    foreignColumns: [mediaPosts.eventId, mediaPosts.id],
  }),
  foreignKey({
    name: "media_reports_comment_id_scope_fk",
    columns: [table.eventId, table.commentId],
    foreignColumns: [mediaComments.eventId, mediaComments.id],
  }),
  index("media_reports_event_id_status_idx").on(table.eventId, table.status),
  foreignKey({
    name: "media_reports_comment_id_parent_fk",
    columns: [table.postId, table.commentId],
    foreignColumns: [mediaComments.postId, mediaComments.id],
  }),
  check("media_reports_1_ck", sql`${table.status} IN ('open', 'dismissed', 'actioned')`),
]);

export const certificateTemplates = pgTable("certificate_templates", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  kind: text("kind", { enum: ["participant", "instructor", "assistant", "juror", "award"] }).notNull(),
  version: integer("version").notNull(),
  label: text("label").notNull(),
  layout: jsonb("layout").notNull(),
  attendanceMin: numeric("attendance_min", { precision: 12, scale: 4 }),
  minimumMinutes: integer("minimum_minutes"),
}, (table) => [
  unique("certificate_templates_scope_uq").on(table.eventId, table.id),
  unique("certificate_templates_event_id_kind_version_uq").on(table.eventId, table.kind, table.version),
  check("certificate_templates_1_ck", sql`${table.attendanceMin} IS NULL OR ${table.attendanceMin} BETWEEN 0 AND 100`),
  check("certificate_templates_2_ck", sql`${table.minimumMinutes} IS NULL OR ${table.minimumMinutes} >= 0`),
  check("certificate_templates_3_ck", sql`${table.kind} IN ('participant', 'instructor', 'assistant', 'juror', 'award')`),
]);

export const certificates = pgTable("certificates", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  templateId: uuid("template_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  awardResultId: uuid("award_result_id"),
  fileId: uuid("file_id"),
  verificationCode: text("verification_code").notNull(),
  displayName: text("display_name").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  revokedBy: uuid("revoked_by").references(() => users.id),
  revocationReason: text("revocation_reason"),
}, (table) => [
  foreignKey({
    name: "certificates_template_id_scope_fk",
    columns: [table.eventId, table.templateId],
    foreignColumns: [certificateTemplates.eventId, certificateTemplates.id],
  }),
  foreignKey({
    name: "certificates_award_result_id_scope_fk",
    columns: [table.eventId, table.awardResultId],
    foreignColumns: [awardResults.eventId, awardResults.id],
  }),
  foreignKey({
    name: "certificates_file_id_scope_fk",
    columns: [table.eventId, table.fileId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("certificates_verification_code_uq").on(table.verificationCode),
  index("certificates_event_id_user_id_idx").on(table.eventId, table.userId),
  check("certificates_1_ck", sql`${table.revokedAt} IS NULL OR (${table.revokedBy} IS NOT NULL AND ${table.revocationReason} IS NOT NULL)`),
]);
