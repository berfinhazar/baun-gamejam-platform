ALTER TABLE "applications" ALTER COLUMN "gpa" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "extracted_gpa" numeric(12, 4);--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_extracted_gpa_ck" CHECK ("applications"."extracted_gpa" BETWEEN 0 AND 4);