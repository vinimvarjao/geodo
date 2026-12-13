CREATE TYPE "public"."news_item_kind" AS ENUM('article', 'video');--> statement-breakpoint
CREATE TYPE "public"."news_signal_type" AS ENUM('impression', 'open', 'read', 'watch', 'save', 'dismiss', 'less_like_this', 'crystallized');--> statement-breakpoint
CREATE TYPE "public"."news_source_kind" AS ENUM('rss', 'youtube');--> statement-breakpoint
CREATE TABLE "news_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_id" uuid NOT NULL,
	"kind" "news_item_kind" NOT NULL,
	"url" text NOT NULL,
	"guid" text,
	"title" text NOT NULL,
	"summary" text,
	"author" text,
	"image_url" text,
	"lang" text,
	"published_at" timestamp with time zone NOT NULL,
	"content_html" text,
	"content_text" text,
	"word_count" integer,
	"video_id" text,
	"duration_seconds" integer,
	"transcript" text,
	"extract_status" text DEFAULT 'pending' NOT NULL,
	"embedding" vector(384),
	"topic" text,
	"event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_model" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"prefs" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"state" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_saved" (
	"item_id" uuid PRIMARY KEY NOT NULL,
	"saved_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_signals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"type" "news_signal_type" NOT NULL,
	"value" double precision,
	"at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "news_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "news_source_kind" NOT NULL,
	"feed_url" text NOT NULL,
	"site_url" text,
	"name" text NOT NULL,
	"lang" text,
	"bias" real,
	"bias_note" text,
	"topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"paywall" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"catalog_key" text,
	"last_fetched_at" timestamp with time zone,
	"last_error" text,
	"etag" text,
	"last_modified" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "news_items" ADD CONSTRAINT "news_items_source_id_news_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."news_sources"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_saved" ADD CONSTRAINT "news_saved_item_id_news_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."news_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "news_signals" ADD CONSTRAINT "news_signals_item_id_news_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."news_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "news_items_url_unique" ON "news_items" USING btree ("url");--> statement-breakpoint
CREATE INDEX "news_items_published_idx" ON "news_items" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "news_items_source_idx" ON "news_items" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "news_signals_item_idx" ON "news_signals" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "news_signals_at_idx" ON "news_signals" USING btree ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "news_sources_feed_unique" ON "news_sources" USING btree ("feed_url");