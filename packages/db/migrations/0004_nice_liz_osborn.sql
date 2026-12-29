ALTER TABLE "invitation" DROP CONSTRAINT "invitation_role_ck";--> statement-breakpoint
ALTER TABLE "membership" DROP CONSTRAINT "membership_role_ck";--> statement-breakpoint
ALTER TABLE "membership" DROP CONSTRAINT "membership_course_ck";--> statement-breakpoint
ALTER TABLE "membership" DROP CONSTRAINT "membership_status_ck";--> statement-breakpoint
ALTER TABLE "module_course" DROP CONSTRAINT "module_course_course_ck";--> statement-breakpoint
ALTER TABLE "module_course" DROP CONSTRAINT "module_course_module_id_fk";
--> statement-breakpoint
DROP INDEX "membership_hospital_id_role_status_idx";--> statement-breakpoint
DROP INDEX "invitation_hospital_id_email_uq";--> statement-breakpoint
ALTER TABLE "module_course" ALTER COLUMN "itinerary_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "module_course" ALTER COLUMN "course_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "module" ALTER COLUMN "itinerary_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "rubric" ALTER COLUMN "itinerary_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "module_course" ADD CONSTRAINT "module_course_course_id_fk" FOREIGN KEY ("hospital_id","itinerary_id","course_id") REFERENCES "course"("hospital_id","itinerary_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_course" ADD CONSTRAINT "module_course_module_id_fk" FOREIGN KEY ("hospital_id","itinerary_id","module_id") REFERENCES "module"("hospital_id","itinerary_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module" ADD CONSTRAINT "module_itinerary_id_fk" FOREIGN KEY ("hospital_id","itinerary_id") REFERENCES "itinerary"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rubric" ADD CONSTRAINT "rubric_itinerary_id_fk" FOREIGN KEY ("hospital_id","itinerary_id") REFERENCES "itinerary"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "membership_hospital_id_is_admin_status_idx" ON "membership" USING btree ("hospital_id","is_admin","status");--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_hospital_id_email_uq" ON "invitation" USING btree ("hospital_id",lower("email")) WHERE "invitation"."revoked_at" is null and "invitation"."used_at" is null;--> statement-breakpoint
ALTER TABLE "invitation" DROP COLUMN "role";--> statement-breakpoint
ALTER TABLE "membership" DROP COLUMN "role";--> statement-breakpoint
ALTER TABLE "membership" DROP COLUMN "course";--> statement-breakpoint
ALTER TABLE "membership" DROP COLUMN "join_date";--> statement-breakpoint
-- La clave primaria antigua usa `course`: se retira antes que la columna.
ALTER TABLE "module_course" DROP CONSTRAINT "module_course_pk";
--> statement-breakpoint
ALTER TABLE "module_course" DROP COLUMN "course";--> statement-breakpoint
ALTER TABLE "module_course" ADD CONSTRAINT "module_course_pk" PRIMARY KEY("module_id","course_id");--> statement-breakpoint
ALTER TABLE "rubric" DROP CONSTRAINT "rubric_pk";
--> statement-breakpoint
ALTER TABLE "rubric" ADD CONSTRAINT "rubric_pk" PRIMARY KEY("hospital_id","itinerary_id","year");--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_status_ck" CHECK ("membership"."status" in ('active', 'suspended'));