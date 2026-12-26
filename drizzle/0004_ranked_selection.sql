ALTER TABLE "events" ADD COLUMN "selection_finalized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "selection_finalized_by" uuid;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD COLUMN "total_score" numeric;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD COLUMN "rule_version_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_selection_finalized_by_users_id_fk" FOREIGN KEY ("selection_finalized_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "selection_decisions" ADD CONSTRAINT "selection_decisions_rule_version_id_scope_fk" FOREIGN KEY ("event_id","rule_version_id") REFERENCES "public"."selection_rule_versions"("event_id","id") ON DELETE no action ON UPDATE no action;