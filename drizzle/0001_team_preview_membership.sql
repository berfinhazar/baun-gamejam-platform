ALTER TABLE "team_members" DROP CONSTRAINT "team_members_1_ck";--> statement-breakpoint
DROP INDEX "team_members_active_uq";--> statement-breakpoint
ALTER TABLE "team_members" ALTER COLUMN "joined_at" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "team_members" ALTER COLUMN "joined_at" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_current_team_uq" ON "team_members" USING btree ("team_id","user_id") WHERE "team_members"."left_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "team_members_active_uq" ON "team_members" USING btree ("event_id","user_id") WHERE "team_members"."joined_at" IS NOT NULL AND "team_members"."left_at" IS NULL;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_1_ck" CHECK ("team_members"."left_at" IS NULL OR ("team_members"."joined_at" IS NOT NULL AND "team_members"."left_at" >= "team_members"."joined_at"));
