CREATE TABLE "course" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"itinerary_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "course_hospital_id_id_uq" UNIQUE("hospital_id","id"),
	CONSTRAINT "course_hospital_id_itinerary_id_id_uq" UNIQUE("hospital_id","itinerary_id","id"),
	CONSTRAINT "course_itinerary_id_position_uq" UNIQUE("itinerary_id","position"),
	CONSTRAINT "course_position_ck" CHECK ("course"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "enrollment" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"itinerary_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"role" text NOT NULL,
	"join_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "enrollment_role_ck" CHECK ("enrollment"."role" in ('resident', 'tutor')),
	CONSTRAINT "enrollment_join_date_ck" CHECK ("enrollment"."join_date" is null or "enrollment"."role" = 'resident')
);
--> statement-breakpoint
CREATE TABLE "invitation_course" (
	"hospital_id" uuid NOT NULL,
	"invitation_id" uuid NOT NULL,
	"itinerary_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "invitation_course_pk" PRIMARY KEY("invitation_id","course_id"),
	CONSTRAINT "invitation_course_role_ck" CHECK ("invitation_course"."role" in ('resident', 'tutor'))
);
--> statement-breakpoint
CREATE TABLE "itinerary" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "itinerary_hospital_id_id_uq" UNIQUE("hospital_id","id")
);
--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "used_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "membership" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "module_course" ADD COLUMN "itinerary_id" uuid;--> statement-breakpoint
ALTER TABLE "module_course" ADD COLUMN "course_id" uuid;--> statement-breakpoint
ALTER TABLE "module" ADD COLUMN "itinerary_id" uuid;--> statement-breakpoint
ALTER TABLE "rubric" ADD COLUMN "itinerary_id" uuid;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course" ADD CONSTRAINT "course_itinerary_id_fk" FOREIGN KEY ("hospital_id","itinerary_id") REFERENCES "itinerary"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "enrollment" ADD CONSTRAINT "enrollment_course_id_fk" FOREIGN KEY ("hospital_id","itinerary_id","course_id") REFERENCES "course"("hospital_id","itinerary_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation_course" ADD CONSTRAINT "invitation_course_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_hospital_id_id_uq" UNIQUE("hospital_id","id");--> statement-breakpoint
ALTER TABLE "invitation_course" ADD CONSTRAINT "invitation_course_invitation_id_fk" FOREIGN KEY ("hospital_id","invitation_id") REFERENCES "invitation"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation_course" ADD CONSTRAINT "invitation_course_course_id_fk" FOREIGN KEY ("hospital_id","itinerary_id","course_id") REFERENCES "course"("hospital_id","itinerary_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary" ADD CONSTRAINT "itinerary_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "enrollment_resident_uq" ON "enrollment" USING btree ("membership_id","itinerary_id") WHERE "enrollment"."role" = 'resident';--> statement-breakpoint
CREATE UNIQUE INDEX "enrollment_tutor_uq" ON "enrollment" USING btree ("membership_id","course_id") WHERE "enrollment"."role" = 'tutor';--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_course_resident_uq" ON "invitation_course" USING btree ("invitation_id","itinerary_id") WHERE "invitation_course"."role" = 'resident';--> statement-breakpoint
CREATE UNIQUE INDEX "itinerary_hospital_id_name_uq" ON "itinerary" USING btree ("hospital_id",lower("name"));--> statement-breakpoint
ALTER TABLE "module" ADD CONSTRAINT "module_hospital_id_itinerary_id_id_uq" UNIQUE("hospital_id","itinerary_id","id");