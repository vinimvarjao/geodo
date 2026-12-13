ALTER TYPE "public"."book_format" ADD VALUE 'fb2' BEFORE 'pdf';--> statement-breakpoint
ALTER TYPE "public"."book_format" ADD VALUE 'cbz' BEFORE 'pdf';--> statement-breakpoint
CREATE SEQUENCE "public"."sync_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "settings" (
	"user_id" uuid NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"hlc" text NOT NULL,
	"seq" bigint DEFAULT nextval('sync_seq') NOT NULL,
	CONSTRAINT "settings_user_id_key_pk" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
UPDATE "annotations" SET "color" = 'yellow' WHERE "color" IS NULL;--> statement-breakpoint
ALTER TABLE "annotations" ALTER COLUMN "color" SET DEFAULT 'yellow';--> statement-breakpoint
ALTER TABLE "annotations" ALTER COLUMN "color" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "events" DROP COLUMN "seq";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "annotations" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "added_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "books" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "reading_positions" ADD COLUMN "chapter" text;--> statement-breakpoint
ALTER TABLE "reading_positions" ADD COLUMN "seq" bigint DEFAULT nextval('sync_seq') NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "settings_seq_idx" ON "settings" USING btree ("seq");--> statement-breakpoint
CREATE INDEX "annotations_seq_idx" ON "annotations" USING btree ("seq");--> statement-breakpoint
CREATE INDEX "books_seq_idx" ON "books" USING btree ("seq");--> statement-breakpoint
CREATE INDEX "events_seq_idx" ON "events" USING btree ("seq");--> statement-breakpoint
CREATE INDEX "reading_positions_seq_idx" ON "reading_positions" USING btree ("seq");