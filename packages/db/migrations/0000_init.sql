CREATE TABLE "account" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"full_name" text,
	"email_verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid,
	"actor_account_id" uuid NOT NULL,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "file" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"owner_membership_id" uuid NOT NULL,
	"purpose" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"encrypted" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_hospital_id_id_uq" UNIQUE("hospital_id","id"),
	CONSTRAINT "file_storage_key_uq" UNIQUE("storage_key"),
	CONSTRAINT "file_purpose_ck" CHECK ("file"."purpose" in ('question_image', 'case_image', 'achievement_proof'))
);
--> statement-breakpoint
CREATE TABLE "hospital" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hospital_slug_uq" UNIQUE("slug"),
	CONSTRAINT "hospital_status_ck" CHECK ("hospital"."status" in ('active', 'archived'))
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "invitation_role_ck" CHECK ("invitation"."role" in ('resident', 'tutor', 'admin'))
);
--> statement-breakpoint
CREATE TABLE "magic_link" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "membership" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"alias" text NOT NULL,
	"role" text NOT NULL,
	"status" text NOT NULL,
	"course" smallint,
	"join_date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "membership_hospital_id_account_id_uq" UNIQUE("hospital_id","account_id"),
	CONSTRAINT "membership_hospital_id_id_uq" UNIQUE("hospital_id","id"),
	CONSTRAINT "membership_id_hospital_id_account_id_uq" UNIQUE("id","hospital_id","account_id"),
	CONSTRAINT "membership_role_ck" CHECK ("membership"."role" in ('resident', 'tutor', 'admin')),
	CONSTRAINT "membership_status_ck" CHECK ("membership"."status" in ('pending', 'active', 'rejected', 'suspended')),
	CONSTRAINT "membership_course_ck" CHECK ("membership"."course" between 1 and 5),
	CONSTRAINT "membership_alias_ck" CHECK (char_length("membership"."alias") between 2 and 30)
);
--> statement-breakpoint
CREATE TABLE "platform_role_assignment" (
	"account_id" uuid NOT NULL,
	"role" text NOT NULL,
	"granted_by" uuid,
	"granted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_role_assignment_pk" PRIMARY KEY("account_id","role"),
	CONSTRAINT "platform_role_assignment_role_ck" CHECK ("platform_role_assignment"."role" = 'platform_admin')
);
--> statement-breakpoint
CREATE TABLE "rate_limit" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer NOT NULL,
	CONSTRAINT "rate_limit_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id_hash" text PRIMARY KEY NOT NULL,
	"account_id" uuid NOT NULL,
	"active_hospital_id" uuid,
	"active_membership_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	CONSTRAINT "session_active_ck" CHECK (("session"."active_hospital_id" is null) = ("session"."active_membership_id" is null))
);
--> statement-breakpoint
CREATE TABLE "clinical_case" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone,
	CONSTRAINT "clinical_case_hospital_id_id_uq" UNIQUE("hospital_id","id")
);
--> statement-breakpoint
CREATE TABLE "clinical_case_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"case_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"options" jsonb NOT NULL,
	"reference_option" text NOT NULL,
	"explanation" text NOT NULL,
	"image_file_id" uuid,
	"published" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clinical_case_version_case_id_version_uq" UNIQUE("case_id","version"),
	CONSTRAINT "clinical_case_version_hospital_id_case_id_id_uq" UNIQUE("hospital_id","case_id","id"),
	CONSTRAINT "clinical_case_version_hospital_id_id_uq" UNIQUE("hospital_id","id"),
	CONSTRAINT "clinical_case_version_title_ck" CHECK (char_length("clinical_case_version"."title") <= 160),
	CONSTRAINT "clinical_case_version_options_ck" CHECK (jsonb_array_length("clinical_case_version"."options") between 2 and 6),
	CONSTRAINT "clinical_case_version_reference_option_ck" CHECK ("clinical_case_version"."reference_option" in ('A', 'B', 'C', 'D', 'E', 'F') and ascii("clinical_case_version"."reference_option") - ascii('A') < jsonb_array_length("clinical_case_version"."options"))
);
--> statement-breakpoint
CREATE TABLE "module_course" (
	"hospital_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"course" smallint NOT NULL,
	CONSTRAINT "module_course_pk" PRIMARY KEY("module_id","course"),
	CONSTRAINT "module_course_course_ck" CHECK ("module_course"."course" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "module_link" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"source" text,
	"url" text NOT NULL,
	CONSTRAINT "module_link_module_id_kind_position_uq" UNIQUE("module_id","kind","position"),
	CONSTRAINT "module_link_kind_ck" CHECK ("module_link"."kind" in ('activity', 'bibliography')),
	CONSTRAINT "module_link_url_ck" CHECK ("module_link"."url" ~ '^https://')
);
--> statement-breakpoint
CREATE TABLE "module_resident" (
	"hospital_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	CONSTRAINT "module_resident_pk" PRIMARY KEY("module_id","membership_id")
);
--> statement-breakpoint
CREATE TABLE "question" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"topic" text NOT NULL,
	"current_version_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone,
	CONSTRAINT "question_hospital_id_id_uq" UNIQUE("hospital_id","id"),
	CONSTRAINT "question_hospital_id_module_id_position_uq" UNIQUE("hospital_id","module_id","position"),
	CONSTRAINT "question_position_ck" CHECK ("question"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "question_version" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"stem" text NOT NULL,
	"options" jsonb NOT NULL,
	"correct" text NOT NULL,
	"explanation" text NOT NULL,
	"reference" text,
	"source_url" text,
	"image_file_id" uuid,
	"image_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "question_version_question_id_version_uq" UNIQUE("question_id","version"),
	CONSTRAINT "question_version_hospital_id_question_id_id_uq" UNIQUE("hospital_id","question_id","id"),
	CONSTRAINT "question_version_version_ck" CHECK ("question_version"."version" > 0),
	CONSTRAINT "question_version_options_ck" CHECK (jsonb_array_length("question_version"."options") between 2 and 6),
	CONSTRAINT "question_version_correct_ck" CHECK ("question_version"."correct" in ('A', 'B', 'C', 'D', 'E', 'F') and ascii("question_version"."correct") - ascii('A') < jsonb_array_length("question_version"."options")),
	CONSTRAINT "question_version_source_url_ck" CHECK ("question_version"."source_url" ~ '^https://'),
	CONSTRAINT "question_version_image_url_ck" CHECK ("question_version"."image_url" ~ '^https://'),
	CONSTRAINT "question_version_image_ck" CHECK ("question_version"."image_file_id" is null or "question_version"."image_url" is null)
);
--> statement-breakpoint
CREATE TABLE "module" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"name" text NOT NULL,
	"cover" smallint NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"syllabus" text DEFAULT '' NOT NULL,
	"start_date" date,
	"due_date" date,
	"mandatory" boolean DEFAULT false NOT NULL,
	"simulations_allowed" boolean DEFAULT false NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"pilot_notice" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retired_at" timestamp with time zone,
	CONSTRAINT "module_hospital_id_id_uq" UNIQUE("hospital_id","id"),
	CONSTRAINT "module_name_ck" CHECK (char_length("module"."name") between 1 and 90),
	CONSTRAINT "module_cover_ck" CHECK ("module"."cover" between 1 and 6),
	CONSTRAINT "module_description_ck" CHECK (char_length("module"."description") <= 1500),
	CONSTRAINT "module_syllabus_ck" CHECK (char_length("module"."syllabus") <= 15000),
	CONSTRAINT "module_dates_ck" CHECK ("module"."due_date" >= "module"."start_date")
);
--> statement-breakpoint
CREATE TABLE "module_completion" (
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "module_completion_pk" PRIMARY KEY("membership_id","module_id")
);
--> statement-breakpoint
CREATE TABLE "question_confirmation" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"confirmed_at" timestamp with time zone NOT NULL,
	"confirmed_year" smallint NOT NULL,
	CONSTRAINT "question_confirmation_membership_id_question_id_uq" UNIQUE("membership_id","question_id"),
	CONSTRAINT "question_confirmation_hospital_id_membership_id_id_uq" UNIQUE("hospital_id","membership_id","id")
);
--> statement-breakpoint
CREATE TABLE "achievement" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"done_on" date NOT NULL,
	"description" text,
	"file_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"review_comment" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "achievement_category_ck" CHECK ("achievement"."category" in ('publication', 'research', 'congress', 'course', 'clinical_session', 'other')),
	CONSTRAINT "achievement_status_ck" CHECK ("achievement"."status" in ('pending', 'validated', 'returned'))
);
--> statement-breakpoint
CREATE TABLE "rubric" (
	"hospital_id" uuid NOT NULL,
	"year" smallint NOT NULL,
	"study_points" numeric NOT NULL,
	"weights" jsonb NOT NULL,
	CONSTRAINT "rubric_pk" PRIMARY KEY("hospital_id","year")
);
--> statement-breakpoint
CREATE TABLE "attempt" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"config" jsonb NOT NULL,
	"deadline_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"correct_count" integer,
	"score" numeric(3, 1),
	CONSTRAINT "attempt_hospital_id_membership_id_id_uq" UNIQUE("hospital_id","membership_id","id"),
	CONSTRAINT "attempt_status_ck" CHECK ("attempt"."status" in ('open', 'submitted', 'expired')),
	CONSTRAINT "attempt_result_ck" CHECK (num_nulls("attempt"."score", "attempt"."correct_count", "attempt"."closed_at") = case when "attempt"."status" = 'open' then 3 else 0 end)
);
--> statement-breakpoint
CREATE TABLE "attempt_item" (
	"id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"question_id" uuid NOT NULL,
	"version_id" uuid NOT NULL,
	"option_order" jsonb NOT NULL,
	"selected" text,
	CONSTRAINT "attempt_item_attempt_id_position_uq" UNIQUE("attempt_id","position"),
	CONSTRAINT "attempt_item_attempt_id_question_id_uq" UNIQUE("attempt_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "case_decision" (
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"case_version_id" uuid NOT NULL,
	"selected" text NOT NULL,
	"decided_at" timestamp with time zone NOT NULL,
	CONSTRAINT "case_decision_pk" PRIMARY KEY("membership_id","case_version_id")
);
--> statement-breakpoint
CREATE TABLE "question_answer" (
	"confirmation_id" uuid PRIMARY KEY NOT NULL,
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"selected" text NOT NULL,
	"is_correct" boolean NOT NULL,
	CONSTRAINT "question_answer_selected_ck" CHECK ("question_answer"."selected" in ('A', 'B', 'C', 'D', 'E', 'F'))
);
--> statement-breakpoint
CREATE TABLE "question_mark" (
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"favorite" boolean NOT NULL,
	"doubtful" boolean NOT NULL,
	CONSTRAINT "question_mark_pk" PRIMARY KEY("membership_id","question_id")
);
--> statement-breakpoint
CREATE TABLE "study_cursor" (
	"hospital_id" uuid NOT NULL,
	"membership_id" uuid NOT NULL,
	"module_id" uuid NOT NULL,
	"question_id" uuid NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "study_cursor_pk" PRIMARY KEY("membership_id","module_id")
);
--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_event" ADD CONSTRAINT "audit_event_actor_account_id_fk" FOREIGN KEY ("actor_account_id") REFERENCES "account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_owner_membership_id_fk" FOREIGN KEY ("hospital_id","owner_membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_created_by_fk" FOREIGN KEY ("hospital_id","created_by") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "membership" ADD CONSTRAINT "membership_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_role_assignment" ADD CONSTRAINT "platform_role_assignment_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "platform_role_assignment" ADD CONSTRAINT "platform_role_assignment_granted_by_fk" FOREIGN KEY ("granted_by") REFERENCES "account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_active_membership_fk" FOREIGN KEY ("active_membership_id","active_hospital_id","account_id") REFERENCES "membership"("id","hospital_id","account_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_case" ADD CONSTRAINT "clinical_case_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_case" ADD CONSTRAINT "clinical_case_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_case" ADD CONSTRAINT "clinical_case_current_version_id_fk" FOREIGN KEY ("hospital_id","id","current_version_id") REFERENCES "clinical_case_version"("hospital_id","case_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_case_version" ADD CONSTRAINT "clinical_case_version_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_case_version" ADD CONSTRAINT "clinical_case_version_case_id_fk" FOREIGN KEY ("hospital_id","case_id") REFERENCES "clinical_case"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clinical_case_version" ADD CONSTRAINT "clinical_case_version_image_file_id_fk" FOREIGN KEY ("hospital_id","image_file_id") REFERENCES "file"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_course" ADD CONSTRAINT "module_course_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_course" ADD CONSTRAINT "module_course_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_link" ADD CONSTRAINT "module_link_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_link" ADD CONSTRAINT "module_link_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resident" ADD CONSTRAINT "module_resident_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resident" ADD CONSTRAINT "module_resident_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_resident" ADD CONSTRAINT "module_resident_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question" ADD CONSTRAINT "question_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question" ADD CONSTRAINT "question_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question" ADD CONSTRAINT "question_current_version_id_fk" FOREIGN KEY ("hospital_id","id","current_version_id") REFERENCES "question_version"("hospital_id","question_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_version" ADD CONSTRAINT "question_version_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_version" ADD CONSTRAINT "question_version_question_id_fk" FOREIGN KEY ("hospital_id","question_id") REFERENCES "question"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_version" ADD CONSTRAINT "question_version_image_file_id_fk" FOREIGN KEY ("hospital_id","image_file_id") REFERENCES "file"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module" ADD CONSTRAINT "module_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_completion" ADD CONSTRAINT "module_completion_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_completion" ADD CONSTRAINT "module_completion_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "module_completion" ADD CONSTRAINT "module_completion_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_confirmation" ADD CONSTRAINT "question_confirmation_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_confirmation" ADD CONSTRAINT "question_confirmation_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_confirmation" ADD CONSTRAINT "question_confirmation_question_id_fk" FOREIGN KEY ("hospital_id","question_id") REFERENCES "question"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_confirmation" ADD CONSTRAINT "question_confirmation_version_id_fk" FOREIGN KEY ("hospital_id","question_id","version_id") REFERENCES "question_version"("hospital_id","question_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_reviewed_by_fk" FOREIGN KEY ("hospital_id","reviewed_by") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "achievement" ADD CONSTRAINT "achievement_file_id_fk" FOREIGN KEY ("hospital_id","file_id") REFERENCES "file"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rubric" ADD CONSTRAINT "rubric_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt" ADD CONSTRAINT "attempt_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_item" ADD CONSTRAINT "attempt_item_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_item" ADD CONSTRAINT "attempt_item_attempt_id_fk" FOREIGN KEY ("hospital_id","membership_id","attempt_id") REFERENCES "attempt"("hospital_id","membership_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attempt_item" ADD CONSTRAINT "attempt_item_version_id_fk" FOREIGN KEY ("hospital_id","question_id","version_id") REFERENCES "question_version"("hospital_id","question_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_decision" ADD CONSTRAINT "case_decision_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_decision" ADD CONSTRAINT "case_decision_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_decision" ADD CONSTRAINT "case_decision_case_version_id_fk" FOREIGN KEY ("hospital_id","case_version_id") REFERENCES "clinical_case_version"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_answer" ADD CONSTRAINT "question_answer_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_answer" ADD CONSTRAINT "question_answer_confirmation_id_fk" FOREIGN KEY ("hospital_id","membership_id","confirmation_id") REFERENCES "question_confirmation"("hospital_id","membership_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_mark" ADD CONSTRAINT "question_mark_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_mark" ADD CONSTRAINT "question_mark_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "question_mark" ADD CONSTRAINT "question_mark_question_id_fk" FOREIGN KEY ("hospital_id","question_id") REFERENCES "question"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_cursor" ADD CONSTRAINT "study_cursor_hospital_id_fk" FOREIGN KEY ("hospital_id") REFERENCES "hospital"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_cursor" ADD CONSTRAINT "study_cursor_membership_id_fk" FOREIGN KEY ("hospital_id","membership_id") REFERENCES "membership"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_cursor" ADD CONSTRAINT "study_cursor_module_id_fk" FOREIGN KEY ("hospital_id","module_id") REFERENCES "module"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_cursor" ADD CONSTRAINT "study_cursor_question_id_fk" FOREIGN KEY ("hospital_id","question_id") REFERENCES "question"("hospital_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_email_uq" ON "account" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "file_hospital_id_purpose_idx" ON "file" USING btree ("hospital_id","purpose");--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_hospital_id_email_uq" ON "invitation" USING btree ("hospital_id",lower("email")) WHERE "invitation"."revoked_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "membership_hospital_id_alias_uq" ON "membership" USING btree ("hospital_id",lower("alias"));--> statement-breakpoint
CREATE INDEX "membership_hospital_id_role_status_idx" ON "membership" USING btree ("hospital_id","role","status");--> statement-breakpoint
CREATE INDEX "session_account_id_idx" ON "session" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "question_hospital_id_module_id_idx" ON "question" USING btree ("hospital_id","module_id") WHERE "question"."retired_at" is null;--> statement-breakpoint
CREATE INDEX "question_confirmation_hospital_id_question_id_idx" ON "question_confirmation" USING btree ("hospital_id","question_id");--> statement-breakpoint
CREATE INDEX "achievement_hospital_id_membership_id_done_on_idx" ON "achievement" USING btree ("hospital_id","membership_id","done_on");--> statement-breakpoint
CREATE INDEX "achievement_hospital_id_status_done_on_idx" ON "achievement" USING btree ("hospital_id","status","done_on");--> statement-breakpoint
CREATE INDEX "attempt_hospital_id_membership_id_module_id_idx" ON "attempt" USING btree ("hospital_id","membership_id","module_id");