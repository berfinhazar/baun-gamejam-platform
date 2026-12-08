import { sql } from "drizzle-orm";
import { check, foreignKey, index, integer, numeric, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { events } from "./events";
import { users } from "./identity";
import { games, jurySelections } from "./jam";

export const awardCategories = pgTable("award_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["jury", "public_vote"] }).notNull(),
  tieBreakRule: text("tie_break_rule").notNull(),
  publicVoteStartsAt: timestamp("public_vote_starts_at", { withTimezone: true }),
  publicVoteEndsAt: timestamp("public_vote_ends_at", { withTimezone: true }),
  resultsAt: timestamp("results_at", { withTimezone: true }).notNull(),
}, (table) => [
  unique("award_categories_scope_uq").on(table.eventId, table.id),
  unique("award_categories_event_id_name_uq").on(table.eventId, table.name),
  check("award_categories_1_ck", sql`${table.publicVoteEndsAt} IS NULL OR ${table.publicVoteEndsAt} > ${table.publicVoteStartsAt}`),
  check("award_categories_2_ck", sql`${table.kind} IN ('jury', 'public_vote')`),
]);

export const juryRubrics = pgTable("jury_rubrics", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  awardId: uuid("award_id").notNull(),
  version: integer("version").notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "jury_rubrics_award_id_scope_fk",
    columns: [table.eventId, table.awardId],
    foreignColumns: [awardCategories.eventId, awardCategories.id],
  }),
  unique("jury_rubrics_scope_uq").on(table.eventId, table.id),
  unique("jury_rubrics_award_id_version_uq").on(table.awardId, table.version),
]);

export const juryCriteria = pgTable("jury_criteria", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  rubricId: uuid("rubric_id").notNull(),
  label: text("label").notNull(),
  weight: numeric("weight", { precision: 12, scale: 4 }).notNull(),
  minScore: numeric("min_score", { precision: 12, scale: 4 }).notNull(),
  maxScore: numeric("max_score", { precision: 12, scale: 4 }).notNull(),
}, (table) => [
  foreignKey({
    name: "jury_criteria_rubric_id_scope_fk",
    columns: [table.eventId, table.rubricId],
    foreignColumns: [juryRubrics.eventId, juryRubrics.id],
  }),
  unique("jury_criteria_scope_uq").on(table.eventId, table.id),
  index("jury_criteria_rubric_id_idx").on(table.rubricId),
  check("jury_criteria_1_ck", sql`${table.weight} > 0 AND ${table.weight} <= 100`),
  check("jury_criteria_2_ck", sql`${table.maxScore} > ${table.minScore}`),
]);

export const juryAssignments = pgTable("jury_assignments", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  jurorId: uuid("juror_id").references(() => users.id).notNull(),
  selectionId: uuid("selection_id").notNull(),
  rubricId: uuid("rubric_id").notNull(),
}, (table) => [
  foreignKey({
    name: "jury_assignments_selection_id_scope_fk",
    columns: [table.eventId, table.selectionId],
    foreignColumns: [jurySelections.eventId, jurySelections.id],
  }),
  foreignKey({
    name: "jury_assignments_rubric_id_scope_fk",
    columns: [table.eventId, table.rubricId],
    foreignColumns: [juryRubrics.eventId, juryRubrics.id],
  }),
  unique("jury_assignments_scope_uq").on(table.eventId, table.id),
  unique("jury_assignments_juror_id_selection_id_rubric_id_uq").on(table.jurorId, table.selectionId, table.rubricId),
]);

export const juryReviews = pgTable("jury_reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  assignmentId: uuid("assignment_id").notNull(),
  feedback: text("feedback"),
  finalizedAt: timestamp("finalized_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "jury_reviews_assignment_id_scope_fk",
    columns: [table.eventId, table.assignmentId],
    foreignColumns: [juryAssignments.eventId, juryAssignments.id],
  }),
  unique("jury_reviews_scope_uq").on(table.eventId, table.id),
  unique("jury_reviews_assignment_id_uq").on(table.assignmentId),
]);

export const juryScores = pgTable("jury_scores", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  reviewId: uuid("review_id").notNull(),
  criterionId: uuid("criterion_id").notNull(),
  score: numeric("score", { precision: 12, scale: 4 }).notNull(),
}, (table) => [
  foreignKey({
    name: "jury_scores_review_id_scope_fk",
    columns: [table.eventId, table.reviewId],
    foreignColumns: [juryReviews.eventId, juryReviews.id],
  }),
  foreignKey({
    name: "jury_scores_criterion_id_scope_fk",
    columns: [table.eventId, table.criterionId],
    foreignColumns: [juryCriteria.eventId, juryCriteria.id],
  }),
  unique("jury_scores_review_id_criterion_id_uq").on(table.reviewId, table.criterionId),
]);

export const publicVotes = pgTable("public_votes", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  awardId: uuid("award_id").notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  gameId: uuid("game_id").notNull(),
  castAt: timestamp("cast_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    name: "public_votes_award_id_scope_fk",
    columns: [table.eventId, table.awardId],
    foreignColumns: [awardCategories.eventId, awardCategories.id],
  }),
  foreignKey({
    name: "public_votes_game_id_scope_fk",
    columns: [table.eventId, table.gameId],
    foreignColumns: [games.eventId, games.id],
  }),
  unique("public_votes_award_id_user_id_uq").on(table.awardId, table.userId),
  index("public_votes_award_id_game_id_idx").on(table.awardId, table.gameId),
]);

export const awardResults = pgTable("award_results", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventId: uuid("event_id").references(() => events.id).notNull(),
  awardId: uuid("award_id").notNull(),
  gameId: uuid("game_id").notNull(),
  rank: integer("rank").notNull(),
  totalScore: numeric("total_score", { precision: 12, scale: 4 }).notNull(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
}, (table) => [
  foreignKey({
    name: "award_results_award_id_scope_fk",
    columns: [table.eventId, table.awardId],
    foreignColumns: [awardCategories.eventId, awardCategories.id],
  }),
  foreignKey({
    name: "award_results_game_id_scope_fk",
    columns: [table.eventId, table.gameId],
    foreignColumns: [games.eventId, games.id],
  }),
  unique("award_results_scope_uq").on(table.eventId, table.id),
  unique("award_results_award_id_game_id_uq").on(table.awardId, table.gameId),
  index("award_results_award_id_rank_idx").on(table.awardId, table.rank),
  check("award_results_1_ck", sql`${table.rank} > 0`),
]);
