ALTER TABLE "selection_rule_versions" ADD COLUMN "class_bonus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "selection_rule_versions" ADD COLUMN "rejection_bonus" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "selection_rule_versions" ADD COLUMN "tie_break" text DEFAULT 'submitted' NOT NULL;