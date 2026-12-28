CREATE TABLE "ai_assessment_scores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"assessment_id" uuid NOT NULL,
	"criterion_id" uuid NOT NULL,
	"score" numeric(12, 4) NOT NULL,
	"reason" text NOT NULL,
	"quote" text,
	CONSTRAINT "ai_assessment_scores_assessment_criterion_uq" UNIQUE("assessment_id","criterion_id")
);
--> statement-breakpoint
CREATE TABLE "ai_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"rule_version_id" uuid NOT NULL,
	"requested_by" uuid,
	"attempts" integer DEFAULT 0 NOT NULL,
	"input_hash" text,
	"state" text DEFAULT 'queued' NOT NULL,
	"lease_until" timestamp with time zone,
	"model" text,
	"score" numeric(12, 4),
	"summary" text,
	"flags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"github_state" text,
	"error_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "ai_assessments_scope_uq" UNIQUE("event_id","id"),
	CONSTRAINT "ai_assessments_application_rule_uq" UNIQUE("application_id","rule_version_id"),
	CONSTRAINT "ai_assessments_1_ck" CHECK ("ai_assessments"."state" IN ('queued', 'processing', 'done', 'failed')),
	CONSTRAINT "ai_assessments_2_ck" CHECK ("ai_assessments"."score" BETWEEN 0 AND 100),
	CONSTRAINT "ai_assessments_3_ck" CHECK ("ai_assessments"."state" <> 'done' OR "ai_assessments"."score" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "ai_usage" (
	"day" date PRIMARY KEY NOT NULL,
	"requests" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_usage_1_ck" CHECK ("ai_usage"."requests" >= 0)
);
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "ai_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ai_assessment_scores" ADD CONSTRAINT "ai_assessment_scores_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_assessment_scores" ADD CONSTRAINT "ai_assessment_scores_assessment_id_scope_fk" FOREIGN KEY ("event_id","assessment_id") REFERENCES "public"."ai_assessments"("event_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_assessment_scores" ADD CONSTRAINT "ai_assessment_scores_criterion_id_scope_fk" FOREIGN KEY ("event_id","criterion_id") REFERENCES "public"."selection_criteria"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_assessments" ADD CONSTRAINT "ai_assessments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_assessments" ADD CONSTRAINT "ai_assessments_requested_by_users_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_assessments" ADD CONSTRAINT "ai_assessments_application_id_scope_fk" FOREIGN KEY ("event_id","application_id") REFERENCES "public"."applications"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_assessments" ADD CONSTRAINT "ai_assessments_rule_version_id_scope_fk" FOREIGN KEY ("event_id","rule_version_id") REFERENCES "public"."selection_rule_versions"("event_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_assessments_event_id_state_idx" ON "ai_assessments" USING btree ("event_id","state");