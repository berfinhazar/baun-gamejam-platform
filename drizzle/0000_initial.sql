CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"password" text,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"scope" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_provider_id_account_id_uq" UNIQUE("provider_id","account_id")
);
--> statement-breakpoint
CREATE TABLE "auth_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"email" text,
	"purpose" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_tokens_token_hash_uq" UNIQUE("token_hash"),
	CONSTRAINT "auth_tokens_1_ck" CHECK ("auth_tokens"."user_id" IS NOT NULL OR "auth_tokens"."email" IS NOT NULL),
	CONSTRAINT "auth_tokens_2_ck" CHECK ("auth_tokens"."purpose" IN ('email_verify', 'activate', 'reset', 'applicant_access'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_uq" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "student_email_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"domain" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "student_email_domains_domain_uq" UNIQUE("domain"),
	CONSTRAINT "student_email_domains_1_ck" CHECK ("student_email_domains"."domain" = lower(trim("student_email_domains"."domain")))
);
--> statement-breakpoint
CREATE TABLE "system_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "system_roles_user_id_role_uq" UNIQUE("user_id","role"),
	CONSTRAINT "system_roles_1_ck" CHECK ("system_roles"."role" IN ('administrator'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_uq" UNIQUE("email"),
	CONSTRAINT "users_1_ck" CHECK ("users"."email" = lower(trim("users"."email")))
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"capacity" integer NOT NULL,
	CONSTRAINT "event_categories_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "event_categories_event_id_code_uq" UNIQUE("event_id","code"),
	CONSTRAINT "event_categories_1_ck" CHECK ("event_categories"."capacity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "event_faqs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"question" text NOT NULL,
	"answer" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "event_faqs_event_id_position_uq" UNIQUE("event_id","position")
);
--> statement-breakpoint
CREATE TABLE "event_people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role_label" text NOT NULL,
	"public_name" text NOT NULL,
	"bio" text,
	"photo_key" text,
	"position" integer NOT NULL,
	CONSTRAINT "event_people_event_id_user_id_role_label_uq" UNIQUE("event_id","user_id","role_label")
);
--> statement-breakpoint
CREATE TABLE "event_phases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"visible" boolean DEFAULT false NOT NULL,
	CONSTRAINT "event_phases_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "event_phases_event_id_kind_uq" UNIQUE("event_id","kind"),
	CONSTRAINT "event_phases_1_ck" CHECK ("event_phases"."ends_at" > "event_phases"."starts_at"),
	CONSTRAINT "event_phases_2_ck" CHECK ("event_phases"."kind" IN ('application', 'training', 'jam', 'results'))
);
--> statement-breakpoint
CREATE TABLE "event_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "event_roles_event_id_user_id_role_uq" UNIQUE("event_id","user_id","role"),
	CONSTRAINT "event_roles_1_ck" CHECK ("event_roles"."role" IN ('organizer', 'instructor', 'assistant', 'juror', 'participant', 'applicant'))
);
--> statement-breakpoint
CREATE TABLE "event_rule_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"attendance_threshold" numeric(12, 4) NOT NULL,
	"invite_hours" integer NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "event_rule_versions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "event_rule_versions_event_id_version_uq" UNIQUE("event_id","version"),
	CONSTRAINT "event_rule_versions_1_ck" CHECK ("event_rule_versions"."version" > 0),
	CONSTRAINT "event_rule_versions_2_ck" CHECK ("event_rule_versions"."attendance_threshold" BETWEEN 0 AND 100),
	CONSTRAINT "event_rule_versions_3_ck" CHECK ("event_rule_versions"."invite_hours" > 0)
);
--> statement-breakpoint
CREATE TABLE "event_theme_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"theme_version_id" uuid NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_theme_publications_event_id_uq" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"year" integer NOT NULL,
	"description" text NOT NULL,
	"location" text NOT NULL,
	"contact_email" text NOT NULL,
	"rules" text NOT NULL,
	"timezone" text NOT NULL,
	"status" text NOT NULL,
	"copied_from_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_slug_uq" UNIQUE("slug"),
	CONSTRAINT "events_1_ck" CHECK ("events"."status" IN ('draft', 'published', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "theme_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"label" text NOT NULL,
	"logo_key" text,
	"cover_key" text,
	"background_key" text,
	"palette" jsonb NOT NULL,
	"font_key" text NOT NULL,
	"homepage_layout" jsonb NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "theme_versions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "theme_versions_event_id_version_uq" UNIQUE("event_id","version"),
	CONSTRAINT "theme_versions_1_ck" CHECK ("theme_versions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"owner_id" uuid,
	"storage_key" text NOT NULL,
	"original_name" text NOT NULL,
	"mime_type" text NOT NULL,
	"bytes" bigint NOT NULL,
	"sha256" text NOT NULL,
	"access" text NOT NULL,
	"scan_state" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone,
	CONSTRAINT "files_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "files_storage_key_uq" UNIQUE("storage_key"),
	CONSTRAINT "files_1_ck" CHECK ("files"."bytes" > 0),
	CONSTRAINT "files_2_ck" CHECK ("files"."access" IN ('private', 'event', 'public', 'games')),
	CONSTRAINT "files_3_ck" CHECK ("files"."scan_state" IN ('pending', 'clean', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "storage_quotas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"max_bytes" bigint NOT NULL,
	"used_bytes" bigint NOT NULL,
	CONSTRAINT "storage_quotas_event_id_uq" UNIQUE("event_id"),
	CONSTRAINT "storage_quotas_1_ck" CHECK ("storage_quotas"."used_bytes" BETWEEN 0 AND "storage_quotas"."max_bytes")
);
--> statement-breakpoint
CREATE TABLE "application_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"field_id" uuid NOT NULL,
	"value" jsonb NOT NULL,
	CONSTRAINT "application_answers_application_id_field_id_uq" UNIQUE("application_id","field_id")
);
--> statement-breakpoint
CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"form_version_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"student_id" uuid NOT NULL,
	"user_id" uuid,
	"email" text NOT NULL,
	"full_name" text NOT NULL,
	"phone" text NOT NULL,
	"department_id" uuid NOT NULL,
	"class_year" integer NOT NULL,
	"gpa" numeric(12, 4) NOT NULL,
	"transcript_id" uuid NOT NULL,
	"email_verified_at" timestamp with time zone NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text NOT NULL,
	CONSTRAINT "applications_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "applications_event_id_student_id_uq" UNIQUE("event_id","student_id"),
	CONSTRAINT "applications_event_id_email_uq" UNIQUE("event_id","email"),
	CONSTRAINT "applications_1_ck" CHECK ("applications"."email" = lower(trim("applications"."email"))),
	CONSTRAINT "applications_2_ck" CHECK ("applications"."class_year" > 0),
	CONSTRAINT "applications_3_ck" CHECK ("applications"."gpa" BETWEEN 0 AND 4),
	CONSTRAINT "applications_4_ck" CHECK ("applications"."status" IN ('submitted', 'under_review', 'rejected', 'waitlisted', 'accepted', 'withdrawn'))
);
--> statement-breakpoint
CREATE TABLE "candidate_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"organizer_id" uuid NOT NULL,
	"private_note" text,
	"completed_at" timestamp with time zone,
	CONSTRAINT "candidate_reviews_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "candidate_reviews_application_rule_organizer_uq" UNIQUE("application_id","rule_version_id","organizer_id")
);
--> statement-breakpoint
CREATE TABLE "candidate_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"criterion_id" uuid NOT NULL,
	"score" numeric(12, 4) NOT NULL,
	CONSTRAINT "candidate_scores_review_id_criterion_id_uq" UNIQUE("review_id","criterion_id")
);
--> statement-breakpoint
CREATE TABLE "departments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"faculty_id" uuid NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "departments_faculty_id_code_uq" UNIQUE("faculty_id","code")
);
--> statement-breakpoint
CREATE TABLE "faculties" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "faculties_code_uq" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "form_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"form_version_id" uuid NOT NULL,
	"key" text NOT NULL,
	"label" text NOT NULL,
	"field_type" text NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "form_fields_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "form_fields_form_version_id_key_uq" UNIQUE("form_version_id","key"),
	CONSTRAINT "form_fields_form_version_id_position_uq" UNIQUE("form_version_id","position"),
	CONSTRAINT "form_fields_1_ck" CHECK ("form_fields"."field_type" IN ('text', 'long_text', 'email', 'phone', 'integer', 'decimal', 'url', 'choice', 'file'))
);
--> statement-breakpoint
CREATE TABLE "form_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"form_field_id" uuid NOT NULL,
	"value" text NOT NULL,
	"label" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "form_options_form_field_id_value_uq" UNIQUE("form_field_id","value")
);
--> statement-breakpoint
CREATE TABLE "form_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "form_versions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "form_versions_event_id_version_uq" UNIQUE("event_id","version")
);
--> statement-breakpoint
CREATE TABLE "invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"decision_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"status" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone,
	CONSTRAINT "invitations_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "invitations_decision_id_uq" UNIQUE("decision_id"),
	CONSTRAINT "invitations_1_ck" CHECK ("invitations"."expires_at" > "invitations"."issued_at"),
	CONSTRAINT "invitations_2_ck" CHECK ("invitations"."status" IN ('pending', 'confirmed', 'declined', 'expired', 'revoked'))
);
--> statement-breakpoint
CREATE TABLE "selection_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"label" text NOT NULL,
	"weight" numeric(12, 4) NOT NULL,
	"min_score" numeric(12, 4) NOT NULL,
	"max_score" numeric(12, 4) NOT NULL,
	CONSTRAINT "selection_criteria_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "selection_criteria_1_ck" CHECK ("selection_criteria"."weight" > 0 AND "selection_criteria"."weight" <= 100),
	CONSTRAINT "selection_criteria_2_ck" CHECK ("selection_criteria"."max_score" > "selection_criteria"."min_score")
);
--> statement-breakpoint
CREATE TABLE "selection_decisions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"status" text NOT NULL,
	"rank" integer,
	"reason" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "selection_decisions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "selection_decisions_application_id_id_uq" UNIQUE("application_id","id"),
	CONSTRAINT "selection_decisions_1_ck" CHECK ("selection_decisions"."status" IN ('accepted', 'waitlisted', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "selection_rule_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"class_priority_years" jsonb NOT NULL,
	"previous_rejection_priority" boolean DEFAULT false NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "selection_rule_versions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "selection_rule_versions_event_id_version_uq" UNIQUE("event_id","version")
);
--> statement-breakpoint
CREATE TABLE "student_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_number_hash" text NOT NULL,
	"student_number_ciphertext" text NOT NULL,
	CONSTRAINT "student_identities_student_number_hash_uq" UNIQUE("student_number_hash")
);
--> statement-breakpoint
CREATE TABLE "student_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"reviewer_id" uuid NOT NULL,
	"evidence_id" uuid,
	"status" text NOT NULL,
	"reason" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "student_verifications_1_ck" CHECK ("student_verifications"."status" IN ('verified', 'additional_evidence', 'rejected'))
);
--> statement-breakpoint
CREATE TABLE "attendance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"window_id" uuid,
	"status" text NOT NULL,
	"source" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendance_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "attendance_session_id_user_id_uq" UNIQUE("session_id","user_id"),
	CONSTRAINT "attendance_1_ck" CHECK ("attendance"."status" IN ('present', 'late', 'excused', 'absent')),
	CONSTRAINT "attendance_2_ck" CHECK ("attendance"."source" IN ('manual', 'qr'))
);
--> statement-breakpoint
CREATE TABLE "attendance_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"attendance_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"previous_status" text NOT NULL,
	"new_status" text NOT NULL,
	"reason" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "attendance_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"opened_by" uuid NOT NULL,
	"opens_at" timestamp with time zone NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "attendance_windows_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "attendance_windows_session_id_id_uq" UNIQUE("session_id","id"),
	CONSTRAINT "attendance_windows_1_ck" CHECK ("attendance_windows"."expires_at" > "attendance_windows"."opens_at")
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"rate_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"approved_minutes" integer NOT NULL,
	"hourly_rate_minor" bigint NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"status" text NOT NULL,
	"paid_at" timestamp with time zone,
	"note" text,
	"correction_reason" text,
	CONSTRAINT "payouts_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "payouts_assignment_id_version_uq" UNIQUE("assignment_id","version"),
	CONSTRAINT "payouts_1_ck" CHECK ("payouts"."version" > 0),
	CONSTRAINT "payouts_2_ck" CHECK ("payouts"."approved_minutes" >= 0 AND "payouts"."hourly_rate_minor" >= 0 AND "payouts"."amount_minor" >= 0),
	CONSTRAINT "payouts_3_ck" CHECK ("payouts"."status" != 'paid' OR "payouts"."paid_at" IS NOT NULL),
	CONSTRAINT "payouts_4_ck" CHECK ("payouts"."version" = 1 OR "payouts"."correction_reason" IS NOT NULL),
	CONSTRAINT "payouts_5_ck" CHECK ("payouts"."status" IN ('pending', 'approved', 'paid'))
);
--> statement-breakpoint
CREATE TABLE "training_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "training_assignments_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "training_assignments_session_id_instructor_id_role_uq" UNIQUE("session_id","instructor_id","role"),
	CONSTRAINT "training_assignments_1_ck" CHECK ("training_assignments"."role" IN ('instructor', 'assistant'))
);
--> statement-breakpoint
CREATE TABLE "training_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"comment" text,
	CONSTRAINT "training_feedback_session_id_author_id_uq" UNIQUE("session_id","author_id"),
	CONSTRAINT "training_feedback_1_ck" CHECK ("training_feedback"."rating" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE TABLE "training_materials" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"label" text NOT NULL,
	"file_id" uuid,
	"url" text,
	CONSTRAINT "training_materials_1_ck" CHECK (("training_materials"."file_id" IS NULL) <> ("training_materials"."url" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "training_questions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "training_questions_scope_uq" UNIQUE("event_id","id")
);
--> statement-breakpoint
CREATE TABLE "training_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"rate_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"effective_at" timestamp with time zone NOT NULL,
	CONSTRAINT "training_rates_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "training_rates_assignment_id_effective_at_uq" UNIQUE("assignment_id","effective_at"),
	CONSTRAINT "training_rates_assignment_id_id_uq" UNIQUE("assignment_id","id"),
	CONSTRAINT "training_rates_1_ck" CHECK ("training_rates"."rate_minor" >= 0),
	CONSTRAINT "training_rates_2_ck" CHECK (char_length("training_rates"."currency") = 3)
);
--> statement-breakpoint
CREATE TABLE "training_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"location" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"planned_minutes" integer NOT NULL,
	"actual_minutes" integer,
	CONSTRAINT "training_sessions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "training_sessions_1_ck" CHECK ("training_sessions"."ends_at" > "training_sessions"."starts_at"),
	CONSTRAINT "training_sessions_2_ck" CHECK ("training_sessions"."planned_minutes" > 0),
	CONSTRAINT "training_sessions_3_ck" CHECK ("training_sessions"."actual_minutes" IS NULL OR "training_sessions"."actual_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "creative_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"label" text NOT NULL,
	"kind" text NOT NULL,
	"required" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	CONSTRAINT "creative_fields_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "creative_fields_rule_version_id_position_uq" UNIQUE("rule_version_id","position"),
	CONSTRAINT "creative_fields_1_ck" CHECK ("creative_fields"."kind" IN ('concept', 'color', 'sentence'))
);
--> statement-breakpoint
CREATE TABLE "creative_inputs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"field_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creative_inputs_field_id_user_id_uq" UNIQUE("field_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "team_category_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_rule_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"per_team" integer NOT NULL,
	CONSTRAINT "team_category_rules_team_rule_id_category_id_uq" UNIQUE("team_rule_id","category_id"),
	CONSTRAINT "team_category_rules_1_ck" CHECK ("team_category_rules"."per_team" >= 0)
);
--> statement-breakpoint
CREATE TABLE "team_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"action" text NOT NULL,
	"reason" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_changes_1_ck" CHECK ("team_changes"."action" IN ('join', 'leave', 'move'))
);
--> statement-breakpoint
CREATE TABLE "team_generations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_rule_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"random_seed" text NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_generations_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "team_generations_1_ck" CHECK ("team_generations"."state" IN ('preview', 'published', 'superseded'))
);
--> statement-breakpoint
CREATE TABLE "team_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"role_label" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	CONSTRAINT "team_members_1_ck" CHECK ("team_members"."left_at" IS NULL OR "team_members"."left_at" >= "team_members"."joined_at")
);
--> statement-breakpoint
CREATE TABLE "team_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"team_count" integer NOT NULL,
	"team_size" integer NOT NULL,
	CONSTRAINT "team_rules_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "team_rules_rule_version_id_uq" UNIQUE("rule_version_id"),
	CONSTRAINT "team_rules_1_ck" CHECK ("team_rules"."team_count" > 0 AND "team_rules"."team_size" > 0)
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"generation_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"logo_id" uuid,
	"github_url" text,
	CONSTRAINT "teams_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "teams_generation_id_slug_uq" UNIQUE("generation_id","slug")
);
--> statement-breakpoint
CREATE TABLE "devlog_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"approved_by" uuid NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"game_entry_path" text,
	CONSTRAINT "game_publications_game_id_uq" UNIQUE("game_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	CONSTRAINT "games_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "games_event_id_slug_uq" UNIQUE("event_id","slug")
);
--> statement-breakpoint
CREATE TABLE "jam_deadline_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"jam_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"previous_deadline" timestamp with time zone NOT NULL,
	"new_deadline" timestamp with time zone NOT NULL,
	"reason" text NOT NULL,
	"changed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "jam_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"theme" text NOT NULL,
	"reveal_at" timestamp with time zone NOT NULL,
	"deadline" timestamp with time zone NOT NULL,
	"rules" text NOT NULL,
	CONSTRAINT "jam_settings_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "jam_settings_event_id_uq" UNIQUE("event_id"),
	CONSTRAINT "jam_settings_1_ck" CHECK ("jam_settings"."deadline" > "jam_settings"."reveal_at")
);
--> statement-breakpoint
CREATE TABLE "jury_selections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"selected_by" uuid NOT NULL,
	"selected_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jury_selections_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "jury_selections_game_id_uq" UNIQUE("game_id")
);
--> statement-breakpoint
CREATE TABLE "submission_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "submission_assets_submission_id_kind_position_uq" UNIQUE("submission_id","kind","position"),
	CONSTRAINT "submission_assets_1_ck" CHECK ("submission_assets"."kind" IN ('screenshot', 'video', 'source', 'other'))
);
--> statement-breakpoint
CREATE TABLE "submission_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"public_name" text NOT NULL,
	"contribution" text NOT NULL,
	CONSTRAINT "submission_members_submission_id_user_id_uq" UNIQUE("submission_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "submission_technologies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"submission_id" uuid NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "submission_technologies_submission_id_name_uq" UNIQUE("submission_id","name")
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"genre" text NOT NULL,
	"engine" text NOT NULL,
	"instructions" text NOT NULL,
	"github_url" text,
	"download_url" text,
	"video_url" text,
	"cover_id" uuid,
	"artifact_id" uuid,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submissions_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "submissions_game_id_version_uq" UNIQUE("game_id","version"),
	CONSTRAINT "submissions_game_id_id_uq" UNIQUE("game_id","id"),
	CONSTRAINT "submissions_1_ck" CHECK ("submissions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "support_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"request_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"requester_id" uuid NOT NULL,
	"responder_id" uuid,
	"subject" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_requests_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "support_requests_1_ck" CHECK ("support_requests"."status" IN ('open', 'in_progress', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "team_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"assigned_to" uuid,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"status" text NOT NULL,
	"due_at" timestamp with time zone,
	CONSTRAINT "team_tasks_1_ck" CHECK ("team_tasks"."status" IN ('open', 'in_progress', 'done'))
);
--> statement-breakpoint
CREATE TABLE "award_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"tie_break_rule" text NOT NULL,
	"public_vote_starts_at" timestamp with time zone,
	"public_vote_ends_at" timestamp with time zone,
	"results_at" timestamp with time zone NOT NULL,
	CONSTRAINT "award_categories_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "award_categories_event_id_name_uq" UNIQUE("event_id","name"),
	CONSTRAINT "award_categories_1_ck" CHECK ("award_categories"."public_vote_ends_at" IS NULL OR "award_categories"."public_vote_ends_at" > "award_categories"."public_vote_starts_at"),
	CONSTRAINT "award_categories_2_ck" CHECK ("award_categories"."kind" IN ('jury', 'public_vote'))
);
--> statement-breakpoint
CREATE TABLE "award_results" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"award_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"rank" integer NOT NULL,
	"total_score" numeric(12, 4) NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "award_results_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "award_results_award_id_game_id_uq" UNIQUE("award_id","game_id"),
	CONSTRAINT "award_results_1_ck" CHECK ("award_results"."rank" > 0)
);
--> statement-breakpoint
CREATE TABLE "jury_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"juror_id" uuid NOT NULL,
	"selection_id" uuid NOT NULL,
	"rubric_id" uuid NOT NULL,
	CONSTRAINT "jury_assignments_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "jury_assignments_juror_id_selection_id_rubric_id_uq" UNIQUE("juror_id","selection_id","rubric_id")
);
--> statement-breakpoint
CREATE TABLE "jury_criteria" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"rubric_id" uuid NOT NULL,
	"label" text NOT NULL,
	"weight" numeric(12, 4) NOT NULL,
	"min_score" numeric(12, 4) NOT NULL,
	"max_score" numeric(12, 4) NOT NULL,
	CONSTRAINT "jury_criteria_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "jury_criteria_1_ck" CHECK ("jury_criteria"."weight" > 0 AND "jury_criteria"."weight" <= 100),
	CONSTRAINT "jury_criteria_2_ck" CHECK ("jury_criteria"."max_score" > "jury_criteria"."min_score")
);
--> statement-breakpoint
CREATE TABLE "jury_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"assignment_id" uuid NOT NULL,
	"feedback" text,
	"finalized_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "jury_reviews_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "jury_reviews_assignment_id_uq" UNIQUE("assignment_id")
);
--> statement-breakpoint
CREATE TABLE "jury_rubrics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"award_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"published_at" timestamp with time zone,
	CONSTRAINT "jury_rubrics_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "jury_rubrics_award_id_version_uq" UNIQUE("award_id","version")
);
--> statement-breakpoint
CREATE TABLE "jury_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"review_id" uuid NOT NULL,
	"criterion_id" uuid NOT NULL,
	"score" numeric(12, 4) NOT NULL,
	CONSTRAINT "jury_scores_review_id_criterion_id_uq" UNIQUE("review_id","criterion_id")
);
--> statement-breakpoint
CREATE TABLE "public_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"award_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"game_id" uuid NOT NULL,
	"cast_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "public_votes_award_id_user_id_uq" UNIQUE("award_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "announcement_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"announcement_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "announcement_roles_announcement_id_role_uq" UNIQUE("announcement_id","role"),
	CONSTRAINT "announcement_roles_1_ck" CHECK ("announcement_roles"."role" IN ('organizer', 'instructor', 'assistant', 'juror', 'participant', 'applicant'))
);
--> statement-breakpoint
CREATE TABLE "announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"publish_at" timestamp with time zone NOT NULL,
	"email_enabled" boolean DEFAULT false NOT NULL,
	"public" boolean DEFAULT false NOT NULL,
	CONSTRAINT "announcements_scope_uq" UNIQUE("event_id","id")
);
--> statement-breakpoint
CREATE TABLE "email_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"message_id" uuid NOT NULL,
	"attempt" integer NOT NULL,
	"success" boolean DEFAULT false NOT NULL,
	"provider_id" text,
	"error_code" text,
	"attempted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_attempts_message_id_attempt_uq" UNIQUE("message_id","attempt"),
	CONSTRAINT "email_attempts_1_ck" CHECK ("email_attempts"."attempt" > 0)
);
--> statement-breakpoint
CREATE TABLE "email_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"key" text NOT NULL,
	"version" integer NOT NULL,
	"subject" text NOT NULL,
	"body" text NOT NULL,
	"active" boolean DEFAULT false NOT NULL,
	CONSTRAINT "email_templates_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "email_templates_event_id_key_version_uq" UNIQUE("event_id","key","version")
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"announcement_id" uuid,
	"kind" text NOT NULL,
	"body" text NOT NULL,
	"visible_at" timestamp with time zone NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "outbox_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"invitation_id" uuid,
	"template_id" uuid,
	"recipient" text NOT NULL,
	"kind" text NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone,
	"state" text NOT NULL,
	CONSTRAINT "outbox_messages_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "outbox_messages_dedupe_key_uq" UNIQUE("dedupe_key"),
	CONSTRAINT "outbox_messages_1_ck" CHECK ("outbox_messages"."state" IN ('pending', 'processing', 'sent', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "reminder_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"phase_id" uuid,
	"trigger_kind" text NOT NULL,
	"minutes_before" integer NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "reminder_rules_1_ck" CHECK ("reminder_rules"."minutes_before" >= 0)
);
--> statement-breakpoint
CREATE TABLE "certificate_templates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"version" integer NOT NULL,
	"label" text NOT NULL,
	"layout" jsonb NOT NULL,
	"attendance_min" numeric(12, 4),
	"minimum_minutes" integer,
	CONSTRAINT "certificate_templates_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "certificate_templates_event_id_kind_version_uq" UNIQUE("event_id","kind","version"),
	CONSTRAINT "certificate_templates_1_ck" CHECK ("certificate_templates"."attendance_min" IS NULL OR "certificate_templates"."attendance_min" BETWEEN 0 AND 100),
	CONSTRAINT "certificate_templates_2_ck" CHECK ("certificate_templates"."minimum_minutes" IS NULL OR "certificate_templates"."minimum_minutes" >= 0),
	CONSTRAINT "certificate_templates_3_ck" CHECK ("certificate_templates"."kind" IN ('participant', 'instructor', 'assistant', 'juror', 'award'))
);
--> statement-breakpoint
CREATE TABLE "certificates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"template_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"award_result_id" uuid,
	"file_id" uuid,
	"verification_code" text NOT NULL,
	"display_name" text NOT NULL,
	"issued_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revoked_by" uuid,
	"revocation_reason" text,
	CONSTRAINT "certificates_verification_code_uq" UNIQUE("verification_code"),
	CONSTRAINT "certificates_1_ck" CHECK ("certificates"."revoked_at" IS NULL OR ("certificates"."revoked_by" IS NOT NULL AND "certificates"."revocation_reason" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "media_albums" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"visibility" text NOT NULL,
	CONSTRAINT "media_albums_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "media_albums_event_id_name_uq" UNIQUE("event_id","name"),
	CONSTRAINT "media_albums_1_ck" CHECK ("media_albums"."visibility" IN ('public', 'event'))
);
--> statement-breakpoint
CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"file_id" uuid NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "media_assets_post_id_position_uq" UNIQUE("post_id","position")
);
--> statement-breakpoint
CREATE TABLE "media_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"body" text NOT NULL,
	"hidden" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_comments_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "media_comments_post_id_id_uq" UNIQUE("post_id","id")
);
--> statement-breakpoint
CREATE TABLE "media_likes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "media_likes_post_id_user_id_uq" UNIQUE("post_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "media_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"album_id" uuid,
	"author_id" uuid NOT NULL,
	"caption" text NOT NULL,
	"visibility" text NOT NULL,
	"state" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_posts_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "media_posts_1_ck" CHECK ("media_posts"."visibility" IN ('public', 'event')),
	CONSTRAINT "media_posts_2_ck" CHECK ("media_posts"."state" IN ('pending', 'published', 'hidden'))
);
--> statement-breakpoint
CREATE TABLE "media_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"comment_id" uuid,
	"reporter_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"status" text NOT NULL,
	"moderator_id" uuid,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "media_reports_1_ck" CHECK ("media_reports"."status" IN ('open', 'dismissed', 'actioned'))
);
--> statement-breakpoint
CREATE TABLE "media_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" uuid,
	"team_id" uuid,
	CONSTRAINT "media_tags_post_id_user_id_uq" UNIQUE("post_id","user_id"),
	CONSTRAINT "media_tags_post_id_team_id_uq" UNIQUE("post_id","team_id"),
	CONSTRAINT "media_tags_1_ck" CHECK (("media_tags"."user_id" IS NULL) <> ("media_tags"."team_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "archive_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"theme_version_id" uuid NOT NULL,
	"published_by" uuid NOT NULL,
	"snapshot" jsonb NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "archive_publications_event_id_uq" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "audit_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid,
	"actor_id" uuid,
	"action" text NOT NULL,
	"resource_type" text NOT NULL,
	"resource_id" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "budget_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"budget_id" uuid NOT NULL,
	"label" text NOT NULL,
	"direction" text NOT NULL,
	CONSTRAINT "budget_categories_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "budget_categories_budget_id_direction_label_uq" UNIQUE("budget_id","direction","label"),
	CONSTRAINT "budget_categories_1_ck" CHECK ("budget_categories"."direction" IN ('income', 'expense'))
);
--> statement-breakpoint
CREATE TABLE "budget_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"payout_id" uuid,
	"sponsor_id" uuid,
	"description" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"booked_at" timestamp with time zone NOT NULL,
	CONSTRAINT "budget_entries_payout_id_uq" UNIQUE("payout_id"),
	CONSTRAINT "budget_entries_1_ck" CHECK ("budget_entries"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"planned_minor" bigint NOT NULL,
	CONSTRAINT "budgets_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "budgets_event_id_uq" UNIQUE("event_id"),
	CONSTRAINT "budgets_1_ck" CHECK ("budgets"."planned_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "catering_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"label" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"servings" integer NOT NULL,
	"notes" text,
	CONSTRAINT "catering_plans_1_ck" CHECK ("catering_plans"."servings" > 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"inventory_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"allocated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"returned_at" timestamp with time zone,
	CONSTRAINT "inventory_allocations_1_ck" CHECK ("inventory_allocations"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "inventory_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"quantity" integer NOT NULL,
	"description" text,
	CONSTRAINT "inventory_items_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "inventory_items_event_id_name_uq" UNIQUE("event_id","name"),
	CONSTRAINT "inventory_items_1_ck" CHECK ("inventory_items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "organizer_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"assigned_to" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"state" text NOT NULL,
	"due_at" timestamp with time zone,
	CONSTRAINT "organizer_tasks_1_ck" CHECK ("organizer_tasks"."state" IN ('open', 'in_progress', 'done'))
);
--> statement-breakpoint
CREATE TABLE "retention_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"category" text NOT NULL,
	"retain_days" integer NOT NULL,
	CONSTRAINT "retention_policies_event_id_category_uq" UNIQUE("event_id","category"),
	CONSTRAINT "retention_policies_1_ck" CHECK ("retention_policies"."retain_days" > 0)
);
--> statement-breakpoint
CREATE TABLE "sponsors" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"url" text,
	"logo_id" uuid,
	"cash_minor" bigint NOT NULL,
	"in_kind_description" text,
	"currency" text NOT NULL,
	CONSTRAINT "sponsors_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "sponsors_event_id_name_uq" UNIQUE("event_id","name"),
	CONSTRAINT "sponsors_1_ck" CHECK ("sponsors"."cash_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "workspace_allocations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	CONSTRAINT "workspace_allocations_1_ck" CHECK ("workspace_allocations"."ends_at" > "workspace_allocations"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"name" text NOT NULL,
	"location" text NOT NULL,
	"capacity" integer NOT NULL,
	CONSTRAINT "workspaces_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "workspaces_event_id_name_uq" UNIQUE("event_id","name"),
	CONSTRAINT "workspaces_1_ck" CHECK ("workspaces"."capacity" > 0)
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_roles" ADD CONSTRAINT "system_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_categories" ADD CONSTRAINT "event_categories_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_faqs" ADD CONSTRAINT "event_faqs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_people" ADD CONSTRAINT "event_people_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_people" ADD CONSTRAINT "event_people_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_phases" ADD CONSTRAINT "event_phases_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_roles" ADD CONSTRAINT "event_roles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_rule_versions" ADD CONSTRAINT "event_rule_versions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_theme_publications" ADD CONSTRAINT "event_theme_publications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_theme_publications" ADD CONSTRAINT "event_theme_publications_theme_version_id_scope_fk" FOREIGN KEY ("event_id","theme_version_id") REFERENCES "public"."theme_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_copied_from_id_events_id_fk" FOREIGN KEY ("copied_from_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "theme_versions" ADD CONSTRAINT "theme_versions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "files" ADD CONSTRAINT "files_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storage_quotas" ADD CONSTRAINT "storage_quotas_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_answers" ADD CONSTRAINT "application_answers_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_answers" ADD CONSTRAINT "application_answers_application_id_scope_fk" FOREIGN KEY ("event_id","application_id") REFERENCES "public"."applications"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "application_answers" ADD CONSTRAINT "application_answers_field_id_scope_fk" FOREIGN KEY ("event_id","field_id") REFERENCES "public"."form_fields"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_id_student_identities_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."student_identities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_department_id_departments_id_fk" FOREIGN KEY ("department_id") REFERENCES "public"."departments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_form_version_id_scope_fk" FOREIGN KEY ("event_id","form_version_id") REFERENCES "public"."form_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_category_id_scope_fk" FOREIGN KEY ("event_id","category_id") REFERENCES "public"."event_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_transcript_id_scope_fk" FOREIGN KEY ("event_id","transcript_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_reviews" ADD CONSTRAINT "candidate_reviews_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_reviews" ADD CONSTRAINT "candidate_reviews_organizer_id_users_id_fk" FOREIGN KEY ("organizer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_reviews" ADD CONSTRAINT "candidate_reviews_application_id_scope_fk" FOREIGN KEY ("event_id","application_id") REFERENCES "public"."applications"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_reviews" ADD CONSTRAINT "candidate_reviews_rule_version_id_scope_fk" FOREIGN KEY ("event_id","rule_version_id") REFERENCES "public"."selection_rule_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_scores" ADD CONSTRAINT "candidate_scores_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_scores" ADD CONSTRAINT "candidate_scores_review_id_scope_fk" FOREIGN KEY ("event_id","review_id") REFERENCES "public"."candidate_reviews"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "candidate_scores" ADD CONSTRAINT "candidate_scores_criterion_id_scope_fk" FOREIGN KEY ("event_id","criterion_id") REFERENCES "public"."selection_criteria"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_faculties_id_fk" FOREIGN KEY ("faculty_id") REFERENCES "public"."faculties"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_fields" ADD CONSTRAINT "form_fields_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_fields" ADD CONSTRAINT "form_fields_form_version_id_scope_fk" FOREIGN KEY ("event_id","form_version_id") REFERENCES "public"."form_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_options" ADD CONSTRAINT "form_options_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_options" ADD CONSTRAINT "form_options_form_field_id_scope_fk" FOREIGN KEY ("event_id","form_field_id") REFERENCES "public"."form_fields"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "form_versions" ADD CONSTRAINT "form_versions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_application_id_scope_fk" FOREIGN KEY ("event_id","application_id") REFERENCES "public"."applications"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_decision_id_scope_fk" FOREIGN KEY ("event_id","decision_id") REFERENCES "public"."selection_decisions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_decision_id_parent_fk" FOREIGN KEY ("application_id","decision_id") REFERENCES "public"."selection_decisions"("application_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_criteria" ADD CONSTRAINT "selection_criteria_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_criteria" ADD CONSTRAINT "selection_criteria_rule_version_id_scope_fk" FOREIGN KEY ("event_id","rule_version_id") REFERENCES "public"."selection_rule_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD CONSTRAINT "selection_decisions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD CONSTRAINT "selection_decisions_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD CONSTRAINT "selection_decisions_application_id_scope_fk" FOREIGN KEY ("event_id","application_id") REFERENCES "public"."applications"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_rule_versions" ADD CONSTRAINT "selection_rule_versions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_verifications" ADD CONSTRAINT "student_verifications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_verifications" ADD CONSTRAINT "student_verifications_reviewer_id_users_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_verifications" ADD CONSTRAINT "student_verifications_application_id_scope_fk" FOREIGN KEY ("event_id","application_id") REFERENCES "public"."applications"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "student_verifications" ADD CONSTRAINT "student_verifications_evidence_id_scope_fk" FOREIGN KEY ("event_id","evidence_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_session_id_scope_fk" FOREIGN KEY ("event_id","session_id") REFERENCES "public"."training_sessions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_window_id_scope_fk" FOREIGN KEY ("event_id","window_id") REFERENCES "public"."attendance_windows"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance" ADD CONSTRAINT "attendance_window_id_parent_fk" FOREIGN KEY ("session_id","window_id") REFERENCES "public"."attendance_windows"("session_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_changes" ADD CONSTRAINT "attendance_changes_attendance_id_scope_fk" FOREIGN KEY ("event_id","attendance_id") REFERENCES "public"."attendance"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_windows" ADD CONSTRAINT "attendance_windows_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_windows" ADD CONSTRAINT "attendance_windows_opened_by_users_id_fk" FOREIGN KEY ("opened_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendance_windows" ADD CONSTRAINT "attendance_windows_session_id_scope_fk" FOREIGN KEY ("event_id","session_id") REFERENCES "public"."training_sessions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_assignment_id_scope_fk" FOREIGN KEY ("event_id","assignment_id") REFERENCES "public"."training_assignments"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_rate_id_scope_fk" FOREIGN KEY ("event_id","rate_id") REFERENCES "public"."training_rates"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_rate_id_parent_fk" FOREIGN KEY ("assignment_id","rate_id") REFERENCES "public"."training_rates"("assignment_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_answers" ADD CONSTRAINT "training_answers_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_answers" ADD CONSTRAINT "training_answers_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_answers" ADD CONSTRAINT "training_answers_question_id_scope_fk" FOREIGN KEY ("event_id","question_id") REFERENCES "public"."training_questions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_instructor_id_users_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_assignments" ADD CONSTRAINT "training_assignments_session_id_scope_fk" FOREIGN KEY ("event_id","session_id") REFERENCES "public"."training_sessions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_feedback" ADD CONSTRAINT "training_feedback_session_id_scope_fk" FOREIGN KEY ("event_id","session_id") REFERENCES "public"."training_sessions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_session_id_scope_fk" FOREIGN KEY ("event_id","session_id") REFERENCES "public"."training_sessions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_materials" ADD CONSTRAINT "training_materials_file_id_scope_fk" FOREIGN KEY ("event_id","file_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_questions" ADD CONSTRAINT "training_questions_session_id_scope_fk" FOREIGN KEY ("event_id","session_id") REFERENCES "public"."training_sessions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_rates" ADD CONSTRAINT "training_rates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_rates" ADD CONSTRAINT "training_rates_assignment_id_scope_fk" FOREIGN KEY ("event_id","assignment_id") REFERENCES "public"."training_assignments"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_sessions" ADD CONSTRAINT "training_sessions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_fields" ADD CONSTRAINT "creative_fields_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_fields" ADD CONSTRAINT "creative_fields_rule_version_id_scope_fk" FOREIGN KEY ("event_id","rule_version_id") REFERENCES "public"."event_rule_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creative_inputs" ADD CONSTRAINT "creative_inputs_field_id_scope_fk" FOREIGN KEY ("event_id","field_id") REFERENCES "public"."creative_fields"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_category_rules" ADD CONSTRAINT "team_category_rules_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_category_rules" ADD CONSTRAINT "team_category_rules_team_rule_id_scope_fk" FOREIGN KEY ("event_id","team_rule_id") REFERENCES "public"."team_rules"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_category_rules" ADD CONSTRAINT "team_category_rules_category_id_scope_fk" FOREIGN KEY ("event_id","category_id") REFERENCES "public"."event_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_changes" ADD CONSTRAINT "team_changes_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_generations" ADD CONSTRAINT "team_generations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_generations" ADD CONSTRAINT "team_generations_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_generations" ADD CONSTRAINT "team_generations_team_rule_id_scope_fk" FOREIGN KEY ("event_id","team_rule_id") REFERENCES "public"."team_rules"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_category_id_scope_fk" FOREIGN KEY ("event_id","category_id") REFERENCES "public"."event_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_rules" ADD CONSTRAINT "team_rules_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_rules" ADD CONSTRAINT "team_rules_rule_version_id_scope_fk" FOREIGN KEY ("event_id","rule_version_id") REFERENCES "public"."event_rule_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_generation_id_scope_fk" FOREIGN KEY ("event_id","generation_id") REFERENCES "public"."team_generations"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_logo_id_scope_fk" FOREIGN KEY ("event_id","logo_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devlog_posts" ADD CONSTRAINT "devlog_posts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devlog_posts" ADD CONSTRAINT "devlog_posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devlog_posts" ADD CONSTRAINT "devlog_posts_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_publications" ADD CONSTRAINT "game_publications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_publications" ADD CONSTRAINT "game_publications_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_publications" ADD CONSTRAINT "game_publications_game_id_scope_fk" FOREIGN KEY ("event_id","game_id") REFERENCES "public"."games"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_publications" ADD CONSTRAINT "game_publications_submission_id_scope_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_publications" ADD CONSTRAINT "game_publications_submission_id_parent_fk" FOREIGN KEY ("game_id","submission_id") REFERENCES "public"."submissions"("game_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jam_deadline_changes" ADD CONSTRAINT "jam_deadline_changes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jam_deadline_changes" ADD CONSTRAINT "jam_deadline_changes_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jam_deadline_changes" ADD CONSTRAINT "jam_deadline_changes_jam_id_scope_fk" FOREIGN KEY ("event_id","jam_id") REFERENCES "public"."jam_settings"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jam_settings" ADD CONSTRAINT "jam_settings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_selections" ADD CONSTRAINT "jury_selections_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_selections" ADD CONSTRAINT "jury_selections_selected_by_users_id_fk" FOREIGN KEY ("selected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_selections" ADD CONSTRAINT "jury_selections_game_id_scope_fk" FOREIGN KEY ("event_id","game_id") REFERENCES "public"."games"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_selections" ADD CONSTRAINT "jury_selections_submission_id_scope_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_selections" ADD CONSTRAINT "jury_selections_submission_id_parent_fk" FOREIGN KEY ("game_id","submission_id") REFERENCES "public"."submissions"("game_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_assets" ADD CONSTRAINT "submission_assets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_assets" ADD CONSTRAINT "submission_assets_submission_id_scope_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_assets" ADD CONSTRAINT "submission_assets_file_id_scope_fk" FOREIGN KEY ("event_id","file_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_members" ADD CONSTRAINT "submission_members_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_members" ADD CONSTRAINT "submission_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_members" ADD CONSTRAINT "submission_members_submission_id_scope_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_technologies" ADD CONSTRAINT "submission_technologies_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submission_technologies" ADD CONSTRAINT "submission_technologies_submission_id_scope_fk" FOREIGN KEY ("event_id","submission_id") REFERENCES "public"."submissions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_game_id_scope_fk" FOREIGN KEY ("event_id","game_id") REFERENCES "public"."games"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_cover_id_scope_fk" FOREIGN KEY ("event_id","cover_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_artifact_id_scope_fk" FOREIGN KEY ("event_id","artifact_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_messages" ADD CONSTRAINT "support_messages_request_id_scope_fk" FOREIGN KEY ("event_id","request_id") REFERENCES "public"."support_requests"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_requester_id_users_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_responder_id_users_id_fk" FOREIGN KEY ("responder_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_requests" ADD CONSTRAINT "support_requests_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tasks" ADD CONSTRAINT "team_tasks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tasks" ADD CONSTRAINT "team_tasks_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_tasks" ADD CONSTRAINT "team_tasks_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_categories" ADD CONSTRAINT "award_categories_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_results" ADD CONSTRAINT "award_results_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_results" ADD CONSTRAINT "award_results_award_id_scope_fk" FOREIGN KEY ("event_id","award_id") REFERENCES "public"."award_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "award_results" ADD CONSTRAINT "award_results_game_id_scope_fk" FOREIGN KEY ("event_id","game_id") REFERENCES "public"."games"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_assignments" ADD CONSTRAINT "jury_assignments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_assignments" ADD CONSTRAINT "jury_assignments_juror_id_users_id_fk" FOREIGN KEY ("juror_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_assignments" ADD CONSTRAINT "jury_assignments_selection_id_scope_fk" FOREIGN KEY ("event_id","selection_id") REFERENCES "public"."jury_selections"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_assignments" ADD CONSTRAINT "jury_assignments_rubric_id_scope_fk" FOREIGN KEY ("event_id","rubric_id") REFERENCES "public"."jury_rubrics"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_criteria" ADD CONSTRAINT "jury_criteria_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_criteria" ADD CONSTRAINT "jury_criteria_rubric_id_scope_fk" FOREIGN KEY ("event_id","rubric_id") REFERENCES "public"."jury_rubrics"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_reviews" ADD CONSTRAINT "jury_reviews_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_reviews" ADD CONSTRAINT "jury_reviews_assignment_id_scope_fk" FOREIGN KEY ("event_id","assignment_id") REFERENCES "public"."jury_assignments"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_rubrics" ADD CONSTRAINT "jury_rubrics_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_rubrics" ADD CONSTRAINT "jury_rubrics_award_id_scope_fk" FOREIGN KEY ("event_id","award_id") REFERENCES "public"."award_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_scores" ADD CONSTRAINT "jury_scores_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_scores" ADD CONSTRAINT "jury_scores_review_id_scope_fk" FOREIGN KEY ("event_id","review_id") REFERENCES "public"."jury_reviews"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jury_scores" ADD CONSTRAINT "jury_scores_criterion_id_scope_fk" FOREIGN KEY ("event_id","criterion_id") REFERENCES "public"."jury_criteria"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_award_id_scope_fk" FOREIGN KEY ("event_id","award_id") REFERENCES "public"."award_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "public_votes" ADD CONSTRAINT "public_votes_game_id_scope_fk" FOREIGN KEY ("event_id","game_id") REFERENCES "public"."games"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_roles" ADD CONSTRAINT "announcement_roles_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcement_roles" ADD CONSTRAINT "announcement_roles_announcement_id_scope_fk" FOREIGN KEY ("event_id","announcement_id") REFERENCES "public"."announcements"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_attempts" ADD CONSTRAINT "email_attempts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_attempts" ADD CONSTRAINT "email_attempts_message_id_scope_fk" FOREIGN KEY ("event_id","message_id") REFERENCES "public"."outbox_messages"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_templates" ADD CONSTRAINT "email_templates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_announcement_id_scope_fk" FOREIGN KEY ("event_id","announcement_id") REFERENCES "public"."announcements"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_messages" ADD CONSTRAINT "outbox_messages_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_messages" ADD CONSTRAINT "outbox_messages_invitation_id_scope_fk" FOREIGN KEY ("event_id","invitation_id") REFERENCES "public"."invitations"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outbox_messages" ADD CONSTRAINT "outbox_messages_template_id_scope_fk" FOREIGN KEY ("event_id","template_id") REFERENCES "public"."email_templates"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_rules" ADD CONSTRAINT "reminder_rules_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_rules" ADD CONSTRAINT "reminder_rules_phase_id_scope_fk" FOREIGN KEY ("event_id","phase_id") REFERENCES "public"."event_phases"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_templates" ADD CONSTRAINT "certificate_templates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_revoked_by_users_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_template_id_scope_fk" FOREIGN KEY ("event_id","template_id") REFERENCES "public"."certificate_templates"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_award_result_id_scope_fk" FOREIGN KEY ("event_id","award_result_id") REFERENCES "public"."award_results"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_file_id_scope_fk" FOREIGN KEY ("event_id","file_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_albums" ADD CONSTRAINT "media_albums_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_post_id_scope_fk" FOREIGN KEY ("event_id","post_id") REFERENCES "public"."media_posts"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_assets" ADD CONSTRAINT "media_assets_file_id_scope_fk" FOREIGN KEY ("event_id","file_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_comments" ADD CONSTRAINT "media_comments_post_id_scope_fk" FOREIGN KEY ("event_id","post_id") REFERENCES "public"."media_posts"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_likes" ADD CONSTRAINT "media_likes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_likes" ADD CONSTRAINT "media_likes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_likes" ADD CONSTRAINT "media_likes_post_id_scope_fk" FOREIGN KEY ("event_id","post_id") REFERENCES "public"."media_posts"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_posts" ADD CONSTRAINT "media_posts_album_id_scope_fk" FOREIGN KEY ("event_id","album_id") REFERENCES "public"."media_albums"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_moderator_id_users_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_post_id_scope_fk" FOREIGN KEY ("event_id","post_id") REFERENCES "public"."media_posts"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_comment_id_scope_fk" FOREIGN KEY ("event_id","comment_id") REFERENCES "public"."media_comments"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_reports" ADD CONSTRAINT "media_reports_comment_id_parent_fk" FOREIGN KEY ("post_id","comment_id") REFERENCES "public"."media_comments"("post_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_post_id_scope_fk" FOREIGN KEY ("event_id","post_id") REFERENCES "public"."media_posts"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media_tags" ADD CONSTRAINT "media_tags_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archive_publications" ADD CONSTRAINT "archive_publications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archive_publications" ADD CONSTRAINT "archive_publications_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "archive_publications" ADD CONSTRAINT "archive_publications_theme_version_id_scope_fk" FOREIGN KEY ("event_id","theme_version_id") REFERENCES "public"."theme_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_categories" ADD CONSTRAINT "budget_categories_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_categories" ADD CONSTRAINT "budget_categories_budget_id_scope_fk" FOREIGN KEY ("event_id","budget_id") REFERENCES "public"."budgets"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_category_id_scope_fk" FOREIGN KEY ("event_id","category_id") REFERENCES "public"."budget_categories"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_payout_id_scope_fk" FOREIGN KEY ("event_id","payout_id") REFERENCES "public"."payouts"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_sponsor_id_scope_fk" FOREIGN KEY ("event_id","sponsor_id") REFERENCES "public"."sponsors"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catering_plans" ADD CONSTRAINT "catering_plans_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_allocations" ADD CONSTRAINT "inventory_allocations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_allocations" ADD CONSTRAINT "inventory_allocations_inventory_id_scope_fk" FOREIGN KEY ("event_id","inventory_id") REFERENCES "public"."inventory_items"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_allocations" ADD CONSTRAINT "inventory_allocations_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_tasks" ADD CONSTRAINT "organizer_tasks_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizer_tasks" ADD CONSTRAINT "organizer_tasks_assigned_to_users_id_fk" FOREIGN KEY ("assigned_to") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "retention_policies" ADD CONSTRAINT "retention_policies_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_logo_id_scope_fk" FOREIGN KEY ("event_id","logo_id") REFERENCES "public"."files"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_allocations" ADD CONSTRAINT "workspace_allocations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_allocations" ADD CONSTRAINT "workspace_allocations_workspace_id_scope_fk" FOREIGN KEY ("event_id","workspace_id") REFERENCES "public"."workspaces"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_allocations" ADD CONSTRAINT "workspace_allocations_team_id_scope_fk" FOREIGN KEY ("event_id","team_id") REFERENCES "public"."teams"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "auth_tokens_expires_at_idx" ON "auth_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "sessions_user_id_expires_at_idx" ON "sessions" USING btree ("user_id","expires_at");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "event_roles_user_id_event_id_idx" ON "event_roles" USING btree ("user_id","event_id");--> statement-breakpoint
CREATE INDEX "events_status_year_idx" ON "events" USING btree ("status","year");--> statement-breakpoint
CREATE INDEX "files_event_id_scan_state_idx" ON "files" USING btree ("event_id","scan_state");--> statement-breakpoint
CREATE INDEX "applications_event_id_status_category_id_idx" ON "applications" USING btree ("event_id","status","category_id");--> statement-breakpoint
CREATE INDEX "applications_student_id_status_idx" ON "applications" USING btree ("student_id","status");--> statement-breakpoint
CREATE INDEX "invitations_event_id_status_expires_at_idx" ON "invitations" USING btree ("event_id","status","expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "invitations_active_uq" ON "invitations" USING btree ("application_id") WHERE "invitations"."status" IN ('pending', 'confirmed');--> statement-breakpoint
CREATE INDEX "selection_criteria_rule_version_id_idx" ON "selection_criteria" USING btree ("rule_version_id");--> statement-breakpoint
CREATE INDEX "selection_decisions_application_id_decided_at_idx" ON "selection_decisions" USING btree ("application_id","decided_at");--> statement-breakpoint
CREATE INDEX "student_verifications_application_id_reviewed_at_idx" ON "student_verifications" USING btree ("application_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "attendance_event_id_user_id_idx" ON "attendance" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "attendance_changes_attendance_id_changed_at_idx" ON "attendance_changes" USING btree ("attendance_id","changed_at");--> statement-breakpoint
CREATE INDEX "attendance_windows_session_id_expires_at_idx" ON "attendance_windows" USING btree ("session_id","expires_at");--> statement-breakpoint
CREATE INDEX "training_answers_question_id_created_at_idx" ON "training_answers" USING btree ("question_id","created_at");--> statement-breakpoint
CREATE INDEX "training_materials_session_id_idx" ON "training_materials" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "training_questions_session_id_created_at_idx" ON "training_questions" USING btree ("session_id","created_at");--> statement-breakpoint
CREATE INDEX "training_sessions_event_id_starts_at_idx" ON "training_sessions" USING btree ("event_id","starts_at");--> statement-breakpoint
CREATE INDEX "team_changes_team_id_changed_at_idx" ON "team_changes" USING btree ("team_id","changed_at");--> statement-breakpoint
CREATE INDEX "team_generations_event_id_created_at_idx" ON "team_generations" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "team_members_team_id_left_at_idx" ON "team_members" USING btree ("team_id","left_at");--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_active_uq" ON "team_members" USING btree ("event_id","user_id") WHERE "team_members"."left_at" IS NULL;--> statement-breakpoint
CREATE INDEX "devlog_posts_team_id_created_at_idx" ON "devlog_posts" USING btree ("team_id","created_at");--> statement-breakpoint
CREATE INDEX "games_team_id_idx" ON "games" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "submissions_event_id_submitted_at_idx" ON "submissions" USING btree ("event_id","submitted_at");--> statement-breakpoint
CREATE INDEX "support_messages_request_id_created_at_idx" ON "support_messages" USING btree ("request_id","created_at");--> statement-breakpoint
CREATE INDEX "support_requests_event_id_status_idx" ON "support_requests" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "team_tasks_team_id_status_idx" ON "team_tasks" USING btree ("team_id","status");--> statement-breakpoint
CREATE INDEX "award_results_award_id_rank_idx" ON "award_results" USING btree ("award_id","rank");--> statement-breakpoint
CREATE INDEX "jury_criteria_rubric_id_idx" ON "jury_criteria" USING btree ("rubric_id");--> statement-breakpoint
CREATE INDEX "public_votes_award_id_game_id_idx" ON "public_votes" USING btree ("award_id","game_id");--> statement-breakpoint
CREATE INDEX "announcements_event_id_publish_at_idx" ON "announcements" USING btree ("event_id","publish_at");--> statement-breakpoint
CREATE INDEX "notifications_user_id_visible_at_idx" ON "notifications" USING btree ("user_id","visible_at");--> statement-breakpoint
CREATE INDEX "outbox_messages_state_available_at_idx" ON "outbox_messages" USING btree ("state","available_at");--> statement-breakpoint
CREATE INDEX "reminder_rules_event_id_trigger_kind_idx" ON "reminder_rules" USING btree ("event_id","trigger_kind");--> statement-breakpoint
CREATE INDEX "certificates_event_id_user_id_idx" ON "certificates" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "media_comments_post_id_created_at_idx" ON "media_comments" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "media_posts_event_id_state_created_at_idx" ON "media_posts" USING btree ("event_id","state","created_at");--> statement-breakpoint
CREATE INDEX "media_reports_event_id_status_idx" ON "media_reports" USING btree ("event_id","status");--> statement-breakpoint
CREATE INDEX "audit_entries_event_id_created_at_idx" ON "audit_entries" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "budget_entries_event_id_booked_at_idx" ON "budget_entries" USING btree ("event_id","booked_at");--> statement-breakpoint
CREATE INDEX "catering_plans_event_id_scheduled_at_idx" ON "catering_plans" USING btree ("event_id","scheduled_at");--> statement-breakpoint
CREATE INDEX "inventory_allocations_inventory_id_returned_at_idx" ON "inventory_allocations" USING btree ("inventory_id","returned_at");--> statement-breakpoint
CREATE INDEX "organizer_tasks_event_id_state_idx" ON "organizer_tasks" USING btree ("event_id","state");--> statement-breakpoint
CREATE INDEX "workspace_allocations_workspace_id_starts_at_idx" ON "workspace_allocations" USING btree ("workspace_id","starts_at");
