import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { events } from "./events";
import { users } from "./identity";
import { files } from "./files";

export const trainingSessions = pgTable("training_sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  plannedMinutes: integer("planned_minutes").notNull(),
  actualMinutes: integer("actual_minutes"),
}, (table) => [
  unique("training_sessions_scope_uq").on(table.eventId, table.id),
  index("training_sessions_event_id_starts_at_idx").on(table.eventId, table.startsAt),
  check("training_sessions_1_ck", sql`${table.endsAt} > ${table.startsAt}`),
  check("training_sessions_2_ck", sql`${table.plannedMinutes} > 0`),
  check("training_sessions_3_ck", sql`${table.actualMinutes} IS NULL OR ${table.actualMinutes} >= 0`),
]);

export const trainingAssignments = pgTable("training_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  sessionId: uuid("session_id").notNull(),
  instructorId: uuid("instructor_id").references(() => users.id).notNull(),
  role: text("role", { enum: ["instructor", "assistant"] }).notNull(),
}, (table) => [
  foreignKey({
    name: "training_assignments_session_id_scope_fk",
    columns: [table.eventId, table.sessionId],
    foreignColumns: [trainingSessions.eventId, trainingSessions.id],
  }),
  unique("training_assignments_scope_uq").on(table.eventId, table.id),
  unique("training_assignments_session_id_instructor_id_role_uq").on(table.sessionId, table.instructorId, table.role),
  check("training_assignments_1_ck", sql`${table.role} IN ('instructor', 'assistant')`),
]);

export const trainingMaterials = pgTable("training_materials", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  sessionId: uuid("session_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  label: text("label").notNull(),
  fileId: uuid("file_id"),
  url: text("url"),
}, (table) => [
  foreignKey({
    name: "training_materials_session_id_scope_fk",
    columns: [table.eventId, table.sessionId],
    foreignColumns: [trainingSessions.eventId, trainingSessions.id],
  }),
  foreignKey({
    name: "training_materials_file_id_scope_fk",
    columns: [table.eventId, table.fileId],
    foreignColumns: [files.eventId, files.id],
  }),
  index("training_materials_session_id_idx").on(table.sessionId),
  check("training_materials_1_ck", sql`(${table.fileId} IS NULL) <> (${table.url} IS NULL)`),
]);

export const trainingQuestions = pgTable("training_questions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  sessionId: uuid("session_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "training_questions_session_id_scope_fk",
    columns: [table.eventId, table.sessionId],
    foreignColumns: [trainingSessions.eventId, trainingSessions.id],
  }),
  unique("training_questions_scope_uq").on(table.eventId, table.id),
  index("training_questions_session_id_created_at_idx").on(table.sessionId, table.createdAt),
]);

export const trainingAnswers = pgTable("training_answers", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  questionId: uuid("question_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "training_answers_question_id_scope_fk",
    columns: [table.eventId, table.questionId],
    foreignColumns: [trainingQuestions.eventId, trainingQuestions.id],
  }),
  index("training_answers_question_id_created_at_idx").on(table.questionId, table.createdAt),
]);

export const trainingFeedback = pgTable("training_feedback", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  sessionId: uuid("session_id").notNull(),
  authorId: uuid("author_id").references(() => users.id).notNull(),
  rating: integer("rating").notNull(),
  comment: text("comment"),
}, (table) => [
  foreignKey({
    name: "training_feedback_session_id_scope_fk",
    columns: [table.eventId, table.sessionId],
    foreignColumns: [trainingSessions.eventId, trainingSessions.id],
  }),
  unique("training_feedback_session_id_author_id_uq").on(table.sessionId, table.authorId),
  check("training_feedback_1_ck", sql`${table.rating} BETWEEN 1 AND 5`),
]);

export const trainingRates = pgTable("training_rates", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  assignmentId: uuid("assignment_id").notNull(),
  rateMinor: bigint("rate_minor", { mode: "bigint" }).notNull(),
  currency: text("currency").notNull(),
  effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull(),
}, (table) => [
  foreignKey({
    name: "training_rates_assignment_id_scope_fk",
    columns: [table.eventId, table.assignmentId],
    foreignColumns: [trainingAssignments.eventId, trainingAssignments.id],
  }),
  unique("training_rates_scope_uq").on(table.eventId, table.id),
  unique("training_rates_assignment_id_effective_at_uq").on(table.assignmentId, table.effectiveAt),
  unique("training_rates_assignment_id_id_uq").on(table.assignmentId, table.id),
  check("training_rates_1_ck", sql`${table.rateMinor} >= 0`),
  check("training_rates_2_ck", sql`char_length(${table.currency}) = 3`),
]);

export const payouts = pgTable("payouts", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  assignmentId: uuid("assignment_id").notNull(),
  rateId: uuid("rate_id").notNull(),
  version: integer("version").notNull(),
  approvedMinutes: integer("approved_minutes").notNull(),
  hourlyRateMinor: bigint("hourly_rate_minor", { mode: "bigint" }).notNull(),
  amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
  currency: text("currency").notNull(),
  approvedBy: uuid("approved_by").references(() => users.id),
  approvedAt: timestamp("approved_at", { withTimezone: true }),
  status: text("status", { enum: ["pending", "approved", "paid"] }).notNull(),
  paidAt: timestamp("paid_at", { withTimezone: true }),
  note: text("note"),
  correctionReason: text("correction_reason"),
}, (table) => [
  foreignKey({
    name: "payouts_assignment_id_scope_fk",
    columns: [table.eventId, table.assignmentId],
    foreignColumns: [trainingAssignments.eventId, trainingAssignments.id],
  }),
  foreignKey({
    name: "payouts_rate_id_scope_fk",
    columns: [table.eventId, table.rateId],
    foreignColumns: [trainingRates.eventId, trainingRates.id],
  }),
  unique("payouts_scope_uq").on(table.eventId, table.id),
  unique("payouts_assignment_id_version_uq").on(table.assignmentId, table.version),
  foreignKey({
    name: "payouts_rate_id_parent_fk",
    columns: [table.assignmentId, table.rateId],
    foreignColumns: [trainingRates.assignmentId, trainingRates.id],
  }),
  check("payouts_1_ck", sql`${table.version} > 0`),
  check("payouts_2_ck", sql`${table.approvedMinutes} >= 0 AND ${table.hourlyRateMinor} >= 0 AND ${table.amountMinor} >= 0`),
  check("payouts_3_ck", sql`${table.status} != 'paid' OR ${table.paidAt} IS NOT NULL`),
  check("payouts_4_ck", sql`${table.version} = 1 OR ${table.correctionReason} IS NOT NULL`),
  check("payouts_5_ck", sql`${table.status} IN ('pending', 'approved', 'paid')`),
]);

export const attendanceWindows = pgTable("attendance_windows", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  sessionId: uuid("session_id").notNull(),
  openedBy: uuid("opened_by").references(() => users.id).notNull(),
  opensAt: timestamp("opens_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "attendance_windows_session_id_scope_fk",
    columns: [table.eventId, table.sessionId],
    foreignColumns: [trainingSessions.eventId, trainingSessions.id],
  }),
  unique("attendance_windows_scope_uq").on(table.eventId, table.id),
  index("attendance_windows_session_id_expires_at_idx").on(table.sessionId, table.expiresAt),
  unique("attendance_windows_session_id_id_uq").on(table.sessionId, table.id),
  check("attendance_windows_1_ck", sql`${table.expiresAt} > ${table.opensAt}`),
]);

export const attendance = pgTable("attendance", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  sessionId: uuid("session_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  windowId: uuid("window_id"),
  status: text("status", { enum: ["present", "late", "excused", "absent"] }).notNull(),
  source: text("source", { enum: ["manual", "qr"] }).notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "attendance_session_id_scope_fk",
    columns: [table.eventId, table.sessionId],
    foreignColumns: [trainingSessions.eventId, trainingSessions.id],
  }),
  foreignKey({
    name: "attendance_window_id_scope_fk",
    columns: [table.eventId, table.windowId],
    foreignColumns: [attendanceWindows.eventId, attendanceWindows.id],
  }),
  unique("attendance_scope_uq").on(table.eventId, table.id),
  unique("attendance_session_id_user_id_uq").on(table.sessionId, table.userId),
  index("attendance_event_id_user_id_idx").on(table.eventId, table.userId),
  foreignKey({
    name: "attendance_window_id_parent_fk",
    columns: [table.sessionId, table.windowId],
    foreignColumns: [attendanceWindows.sessionId, attendanceWindows.id],
  }),
  check("attendance_1_ck", sql`${table.status} IN ('present', 'late', 'excused', 'absent')`),
  check("attendance_2_ck", sql`${table.source} IN ('manual', 'qr')`),
]);

export const attendanceChanges = pgTable("attendance_changes", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  attendanceId: uuid("attendance_id").notNull(),
  actorId: uuid("actor_id").references(() => users.id).notNull(),
  previousStatus: text("previous_status").notNull(),
  newStatus: text("new_status").notNull(),
  reason: text("reason").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "attendance_changes_attendance_id_scope_fk",
    columns: [table.eventId, table.attendanceId],
    foreignColumns: [attendance.eventId, attendance.id],
  }),
  index("attendance_changes_attendance_id_changed_at_idx").on(table.attendanceId, table.changedAt),
]);
