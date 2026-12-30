ALTER TABLE "account" ADD COLUMN "first_name" text;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "last_name" text;--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "alias" text;--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "join_date" date;--> statement-breakpoint
ALTER TABLE "invitation_course" ADD COLUMN "granted_on" date DEFAULT (now() at time zone 'Europe/Madrid')::date NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_hospital_id_alias_uq" ON "invitation" USING btree ("hospital_id",lower("alias")) WHERE "invitation"."revoked_at" is null and "invitation"."used_at" is null;--> statement-breakpoint
ALTER TABLE "invitation_course" DROP CONSTRAINT "invitation_course_pk";
--> statement-breakpoint
ALTER TABLE "invitation_course" ADD CONSTRAINT "invitation_course_pk" PRIMARY KEY("invitation_id","course_id","role");--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_alias_ck" CHECK ("invitation"."alias" is null or char_length("invitation"."alias") between 2 and 30);