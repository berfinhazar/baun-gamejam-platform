CREATE TABLE "sign_in_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"hits" integer NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sign_in_limits_hits_ck" CHECK ("sign_in_limits"."hits" > 0)
);
--> statement-breakpoint
CREATE INDEX "sign_in_limits_expires_at_idx" ON "sign_in_limits" USING btree ("expires_at");
