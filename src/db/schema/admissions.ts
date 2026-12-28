import { sql } from "drizzle-orm";
import { boolean, check, date, foreignKey, index, integer, jsonb, numeric, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { eventCategories, events } from "./events";
import { users } from "./identity";
import { files } from "./files";

export const faculties = pgTable("faculties", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  active: boolean("active").default(true).notNull(),
}, (table) => [
  unique("faculties_code_uq").on(table.code),
]);

export const departments = pgTable("departments", {
  id: uuid("id").defaultRandom().primaryKey(),
  facultyId: uuid("faculty_id").references(() => faculties.id).notNull(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  active: boolean("active").default(true).notNull(),
}, (table) => [
  unique("departments_faculty_id_code_uq").on(table.facultyId, table.code),
]);

export const formVersions = pgTable("form_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  version: integer("version").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  unique("form_versions_scope_uq").on(table.eventId, table.id),
  unique("form_versions_event_id_version_uq").on(table.eventId, table.version),
]);

export const formFields = pgTable("form_fields", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  formVersionId: uuid("form_version_id").notNull(),
  key: text("key").notNull(),
  label: text("label").notNull(),
  fieldType: text("field_type", { enum: ["text", "long_text", "email", "phone", "integer", "decimal", "url", "choice", "file"] }).notNull(),
  required: boolean("required").default(false).notNull(),
  position: integer("position").notNull(),
}, (table) => [
  foreignKey({
    name: "form_fields_form_version_id_scope_fk",
    columns: [table.eventId, table.formVersionId],
    foreignColumns: [formVersions.eventId, formVersions.id],
  }),
  unique("form_fields_scope_uq").on(table.eventId, table.id),
  unique("form_fields_form_version_id_key_uq").on(table.formVersionId, table.key),
  unique("form_fields_form_version_id_position_uq").on(table.formVersionId, table.position),
  check("form_fields_1_ck", sql`${table.fieldType} IN ('text', 'long_text', 'email', 'phone', 'integer', 'decimal', 'url', 'choice', 'file')`),
]);

export const formOptions = pgTable("form_options", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  formFieldId: uuid("form_field_id").notNull(),
  value: text("value").notNull(),
  label: text("label").notNull(),
  position: integer("position").notNull(),
}, (table) => [
  foreignKey({
    name: "form_options_form_field_id_scope_fk",
    columns: [table.eventId, table.formFieldId],
    foreignColumns: [formFields.eventId, formFields.id],
  }),
  unique("form_options_form_field_id_value_uq").on(table.formFieldId, table.value),
]);

export const studentIdentities = pgTable("student_identities", {
  id: uuid("id").defaultRandom().primaryKey(),
  studentNumberHash: text("student_number_hash").notNull(),
  studentNumberCiphertext: text("student_number_ciphertext").notNull(),
}, (table) => [
  unique("student_identities_student_number_hash_uq").on(table.studentNumberHash),
]);

export const applications = pgTable("applications", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  formVersionId: uuid("form_version_id").notNull(),
  categoryId: uuid("category_id").notNull(),
  studentId: uuid("student_id").references(() => studentIdentities.id).notNull(),
  userId: uuid("user_id").references(() => users.id),
  email: text("email").notNull(),
  // Shared course accounts see only the alias in email. The real address stays sealed here.
  deliveryCiphertext: text("delivery_ciphertext"),
  fullName: text("full_name").notNull(),
  phone: text("phone").notNull(),
  departmentId: uuid("department_id").references(() => departments.id).notNull(),
  classYear: integer("class_year").notNull(),
  gpa: numeric("gpa", { precision: 12, scale: 4 }),
  extractedGpa: numeric("extracted_gpa", { precision: 12, scale: 4 }),
  transcriptId: uuid("transcript_id").notNull(),
  aiConsentAt: timestamp("ai_consent_at", { withTimezone: true }),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }).notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  status: text("status", { enum: ["submitted", "under_review", "rejected", "waitlisted", "accepted", "withdrawn"] }).notNull(),
}, (table) => [
  foreignKey({
    name: "applications_form_version_id_scope_fk",
    columns: [table.eventId, table.formVersionId],
    foreignColumns: [formVersions.eventId, formVersions.id],
  }),
  foreignKey({
    name: "applications_category_id_scope_fk",
    columns: [table.eventId, table.categoryId],
    foreignColumns: [eventCategories.eventId, eventCategories.id],
  }),
  foreignKey({
    name: "applications_transcript_id_scope_fk",
    columns: [table.eventId, table.transcriptId],
    foreignColumns: [files.eventId, files.id],
  }),
  unique("applications_scope_uq").on(table.eventId, table.id),
  unique("applications_event_id_student_id_uq").on(table.eventId, table.studentId),
  unique("applications_event_id_email_uq").on(table.eventId, table.email),
  index("applications_event_id_status_category_id_idx").on(table.eventId, table.status, table.categoryId),
  index("applications_student_id_status_idx").on(table.studentId, table.status),
  check("applications_1_ck", sql`${table.email} = lower(trim(${table.email}))`),
  check("applications_2_ck", sql`${table.classYear} > 0`),
  check("applications_extracted_gpa_ck", sql`${table.extractedGpa} BETWEEN 0 AND 4`),
  check("applications_3_ck", sql`${table.gpa} BETWEEN 0 AND 4`),
  check("applications_4_ck", sql`${table.status} IN ('submitted', 'under_review', 'rejected', 'waitlisted', 'accepted', 'withdrawn')`),
]);

export const applicationAnswers = pgTable("application_answers", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  applicationId: uuid("application_id").notNull(),
  fieldId: uuid("field_id").notNull(),
  value: jsonb("value").notNull(),
}, (table) => [
  foreignKey({
    name: "application_answers_application_id_scope_fk",
    columns: [table.eventId, table.applicationId],
    foreignColumns: [applications.eventId, applications.id],
  }),
  foreignKey({
    name: "application_answers_field_id_scope_fk",
    columns: [table.eventId, table.fieldId],
    foreignColumns: [formFields.eventId, formFields.id],
  }),
  unique("application_answers_application_id_field_id_uq").on(table.applicationId, table.fieldId),
]);

export const studentVerifications = pgTable("student_verifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  applicationId: uuid("application_id").notNull(),
  reviewerId: uuid("reviewer_id").references(() => users.id).notNull(),
  evidenceId: uuid("evidence_id"),
  status: text("status", { enum: ["verified", "additional_evidence", "rejected"] }).notNull(),
  reason: text("reason").notNull(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "student_verifications_application_id_scope_fk",
    columns: [table.eventId, table.applicationId],
    foreignColumns: [applications.eventId, applications.id],
  }),
  foreignKey({
    name: "student_verifications_evidence_id_scope_fk",
    columns: [table.eventId, table.evidenceId],
    foreignColumns: [files.eventId, files.id],
  }),
  index("student_verifications_application_id_reviewed_at_idx").on(table.applicationId, table.reviewedAt),
  check("student_verifications_1_ck", sql`${table.status} IN ('verified', 'additional_evidence', 'rejected')`),
]);

export const selectionRuleVersions = pgTable("selection_rule_versions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  version: integer("version").notNull(),
  classBonus: integer("class_bonus").default(0).notNull(),
  rejectionBonus: integer("rejection_bonus").default(0).notNull(),
  tieBreak: text("tie_break", { enum: ["submitted", "gpa"] }).default("submitted").notNull(),
  classPriorityYears: jsonb("class_priority_years").notNull(),
  previousRejectionPriority: boolean("previous_rejection_priority").default(false).notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  unique("selection_rule_versions_scope_uq").on(table.eventId, table.id),
  unique("selection_rule_versions_event_id_version_uq").on(table.eventId, table.version),
]);

export const selectionCriteria = pgTable("selection_criteria", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  ruleVersionId: uuid("rule_version_id").notNull(),
  label: text("label").notNull(),
  weight: numeric("weight", { precision: 12, scale: 4 }).notNull(),
  minScore: numeric("min_score", { precision: 12, scale: 4 }).notNull(),
  maxScore: numeric("max_score", { precision: 12, scale: 4 }).notNull(),
}, (table) => [
  foreignKey({
    name: "selection_criteria_rule_version_id_scope_fk",
    columns: [table.eventId, table.ruleVersionId],
    foreignColumns: [selectionRuleVersions.eventId, selectionRuleVersions.id],
  }),
  unique("selection_criteria_scope_uq").on(table.eventId, table.id),
  index("selection_criteria_rule_version_id_idx").on(table.ruleVersionId),
  check("selection_criteria_1_ck", sql`${table.weight} > 0 AND ${table.weight} <= 100`),
  check("selection_criteria_2_ck", sql`${table.maxScore} > ${table.minScore}`),
]);

export const candidateReviews = pgTable("candidate_reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  applicationId: uuid("application_id").notNull(),
  ruleVersionId: uuid("rule_version_id").notNull(),
  organizerId: uuid("organizer_id").references(() => users.id).notNull(),
  privateNote: text("private_note"),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "candidate_reviews_application_id_scope_fk",
    columns: [table.eventId, table.applicationId],
    foreignColumns: [applications.eventId, applications.id],
  }),
  foreignKey({
    name: "candidate_reviews_rule_version_id_scope_fk",
    columns: [table.eventId, table.ruleVersionId],
    foreignColumns: [selectionRuleVersions.eventId, selectionRuleVersions.id],
  }),
  unique("candidate_reviews_scope_uq").on(table.eventId, table.id),
  unique("candidate_reviews_application_rule_organizer_uq").on(table.applicationId, table.ruleVersionId, table.organizerId),
]);

export const candidateScores = pgTable("candidate_scores", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  reviewId: uuid("review_id").notNull(),
  criterionId: uuid("criterion_id").notNull(),
  score: numeric("score", { precision: 12, scale: 4 }).notNull(),
}, (table) => [
  foreignKey({
    name: "candidate_scores_review_id_scope_fk",
    columns: [table.eventId, table.reviewId],
    foreignColumns: [candidateReviews.eventId, candidateReviews.id],
  }),
  foreignKey({
    name: "candidate_scores_criterion_id_scope_fk",
    columns: [table.eventId, table.criterionId],
    foreignColumns: [selectionCriteria.eventId, selectionCriteria.id],
  }),
  unique("candidate_scores_review_id_criterion_id_uq").on(table.reviewId, table.criterionId),
]);

/** Advisory only. Accepting a candidate always needs a separate organizer decision. */
export const aiAssessments = pgTable("ai_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  applicationId: uuid("application_id").notNull(),
  ruleVersionId: uuid("rule_version_id").notNull(),
  /** Null when the system queued the application itself. */
  requestedBy: uuid("requested_by").references(() => users.id),
  attempts: integer("attempts").default(0).notNull(),
  /** Identical input, model and criteria give the stored scores back instead of a new paid request. */
  inputHash: text("input_hash"),
  state: text("state", { enum: ["queued", "processing", "done", "failed"] }).default("queued").notNull(),
  leaseUntil: timestamp("lease_until", { withTimezone: true }),
  model: text("model"),
  score: numeric("score", { precision: 12, scale: 4 }),
  summary: text("summary"),
  flags: jsonb("flags").$type<string[]>().default([]).notNull(),
  githubState: text("github_state", { enum: ["none", "read", "unavailable"] }),
  errorCode: text("error_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "ai_assessments_application_id_scope_fk",
    columns: [table.eventId, table.applicationId],
    foreignColumns: [applications.eventId, applications.id],
  }),
  foreignKey({
    name: "ai_assessments_rule_version_id_scope_fk",
    columns: [table.eventId, table.ruleVersionId],
    foreignColumns: [selectionRuleVersions.eventId, selectionRuleVersions.id],
  }),
  unique("ai_assessments_scope_uq").on(table.eventId, table.id),
  unique("ai_assessments_application_rule_uq").on(table.applicationId, table.ruleVersionId),
  index("ai_assessments_event_id_state_idx").on(table.eventId, table.state),
  check("ai_assessments_1_ck", sql`${table.state} IN ('queued', 'processing', 'done', 'failed')`),
  check("ai_assessments_2_ck", sql`${table.score} BETWEEN 0 AND 100`),
  check("ai_assessments_3_ck", sql`${table.state} <> 'done' OR ${table.score} IS NOT NULL`),
]);

/** Every paid request, counted before it is sent. Deleting assessments does not give the budget back. */
export const aiUsage = pgTable("ai_usage", {
  day: date("day").primaryKey(),
  requests: integer("requests").default(0).notNull(),
}, (table) => [
  check("ai_usage_1_ck", sql`${table.requests} >= 0`),
]);

export const aiAssessmentScores = pgTable("ai_assessment_scores", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  assessmentId: uuid("assessment_id").notNull(),
  criterionId: uuid("criterion_id").notNull(),
  score: numeric("score", { precision: 12, scale: 4 }).notNull(),
  reason: text("reason").notNull(),
  quote: text("quote"),
}, (table) => [
  foreignKey({
    name: "ai_assessment_scores_assessment_id_scope_fk",
    columns: [table.eventId, table.assessmentId],
    foreignColumns: [aiAssessments.eventId, aiAssessments.id],
  }).onDelete("cascade"),
  foreignKey({
    name: "ai_assessment_scores_criterion_id_scope_fk",
    columns: [table.eventId, table.criterionId],
    foreignColumns: [selectionCriteria.eventId, selectionCriteria.id],
  }),
  unique("ai_assessment_scores_assessment_criterion_uq").on(table.assessmentId, table.criterionId),
]);

export const selectionDecisions = pgTable("selection_decisions", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  applicationId: uuid("application_id").notNull(),
  actorId: uuid("actor_id").references(() => users.id).notNull(),
  status: text("status", { enum: ["accepted", "waitlisted", "rejected"] }).notNull(),
  rank: integer("rank"),
  totalScore: numeric("total_score"),
  ruleVersionId: uuid("rule_version_id"),
  reason: text("reason").notNull(),
  decidedAt: timestamp("decided_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "selection_decisions_rule_version_id_scope_fk",
    columns: [table.eventId, table.ruleVersionId],
    foreignColumns: [selectionRuleVersions.eventId, selectionRuleVersions.id],
  }),
  foreignKey({
    name: "selection_decisions_application_id_scope_fk",
    columns: [table.eventId, table.applicationId],
    foreignColumns: [applications.eventId, applications.id],
  }),
  unique("selection_decisions_scope_uq").on(table.eventId, table.id),
  index("selection_decisions_application_id_decided_at_idx").on(table.applicationId, table.decidedAt),
  unique("selection_decisions_application_id_id_uq").on(table.applicationId, table.id),
  check("selection_decisions_1_ck", sql`${table.status} IN ('accepted', 'waitlisted', 'rejected')`),
]);

export const invitations = pgTable("invitations", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  applicationId: uuid("application_id").notNull(),
  decisionId: uuid("decision_id").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  status: text("status", { enum: ["pending", "confirmed", "declined", "expired", "revoked"] }).notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }).defaultNow().notNull(),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "invitations_application_id_scope_fk",
    columns: [table.eventId, table.applicationId],
    foreignColumns: [applications.eventId, applications.id],
  }),
  foreignKey({
    name: "invitations_decision_id_scope_fk",
    columns: [table.eventId, table.decisionId],
    foreignColumns: [selectionDecisions.eventId, selectionDecisions.id],
  }),
  unique("invitations_scope_uq").on(table.eventId, table.id),
  unique("invitations_decision_id_uq").on(table.decisionId),
  index("invitations_event_id_status_expires_at_idx").on(table.eventId, table.status, table.expiresAt),
  foreignKey({
    name: "invitations_decision_id_parent_fk",
    columns: [table.applicationId, table.decisionId],
    foreignColumns: [selectionDecisions.applicationId, selectionDecisions.id],
  }),
  check("invitations_1_ck", sql`${table.expiresAt} > ${table.issuedAt}`),
  check("invitations_2_ck", sql`${table.status} IN ('pending', 'confirmed', 'declined', 'expired', 'revoked')`),
  uniqueIndex("invitations_active_uq").on(table.applicationId).where(sql`${table.status} IN ('pending', 'confirmed')`),
]);
