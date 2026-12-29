CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
CREATE TABLE "ad_tags" (
	"workspace_id" uuid NOT NULL,
	"ad_id" uuid NOT NULL,
	"dimension" text NOT NULL,
	"value" text,
	"evidence" text DEFAULT '' NOT NULL,
	"human_value" text,
	"human_set_at" timestamp with time zone,
	CONSTRAINT "ad_tags_workspace_id_ad_id_dimension_pk" PRIMARY KEY("workspace_id","ad_id","dimension")
);
--> statement-breakpoint
CREATE TABLE "ads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"no" integer NOT NULL,
	"brand_id" uuid,
	"source" text DEFAULT 'other' NOT NULL,
	"external_id" text,
	"link" text,
	"started_at" date,
	"last_seen_at" date NOT NULL,
	"ended_at" date,
	"copy_text" text DEFAULT '' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"starred" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ads_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "ads_workspace_id_no" UNIQUE("workspace_id","no"),
	CONSTRAINT "ads_workspace_id_external" UNIQUE("workspace_id","source","external_id"),
	CONSTRAINT "ads_source" CHECK ("ads"."source" in ('meta', 'google', 'tiktok', 'other')),
	CONSTRAINT "ads_ended_after_start" CHECK ("ads"."ended_at" >= "ads"."started_at")
);
--> statement-breakpoint
CREATE TABLE "analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"ad_id" uuid NOT NULL,
	"payload" jsonb NOT NULL,
	"author" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "brands" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"domain" text,
	"description" text,
	"socials" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"meta_page_id" text,
	"icon_sha256" text,
	"reviewed_at" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "brands_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "brands_workspace_id_domain" UNIQUE("workspace_id","domain"),
	CONSTRAINT "brands_kind" CHECK ("brands"."kind" in ('own', 'competitor'))
);
--> statement-breakpoint
CREATE TABLE "idea_ads" (
	"workspace_id" uuid NOT NULL,
	"idea_id" uuid NOT NULL,
	"ad_id" uuid NOT NULL,
	CONSTRAINT "idea_ads_workspace_id_idea_id_ad_id_pk" PRIMARY KEY("workspace_id","idea_id","ad_id")
);
--> statement-breakpoint
CREATE TABLE "ideas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"no" integer NOT NULL,
	"title" text NOT NULL,
	"product" text DEFAULT '' NOT NULL,
	"hook_text" text DEFAULT '' NOT NULL,
	"scene" text DEFAULT '' NOT NULL,
	"offer" text DEFAULT '' NOT NULL,
	"cta" text DEFAULT '' NOT NULL,
	"why" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"author" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ideas_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "ideas_workspace_id_no" UNIQUE("workspace_id","no"),
	CONSTRAINT "ideas_status" CHECK ("ideas"."status" in ('new', 'making', 'launched', 'rejected')),
	CONSTRAINT "ideas_author" CHECK ("ideas"."author" in ('person', 'claude'))
);
--> statement-breakpoint
CREATE TABLE "media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"ad_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"position" integer NOT NULL,
	"time_ms" integer,
	"sha256" text NOT NULL,
	"mime" text NOT NULL,
	"bytes" integer NOT NULL,
	"width" integer,
	"height" integer,
	"preview" vector(256),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_kind" CHECK ("media"."kind" in ('image', 'video', 'frame'))
);
--> statement-breakpoint
CREATE TABLE "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"country" text DEFAULT 'UA' NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"ad_counter" integer DEFAULT 0 NOT NULL,
	"idea_counter" integer DEFAULT 0 NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workspaces_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "ad_tags" ADD CONSTRAINT "ad_tags_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_tags" ADD CONSTRAINT "ad_tags_ad" FOREIGN KEY ("workspace_id","ad_id") REFERENCES "public"."ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads" ADD CONSTRAINT "ads_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ads" ADD CONSTRAINT "ads_brand" FOREIGN KEY ("workspace_id","brand_id") REFERENCES "public"."brands"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analyses" ADD CONSTRAINT "analyses_ad" FOREIGN KEY ("workspace_id","ad_id") REFERENCES "public"."ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brands" ADD CONSTRAINT "brands_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_ads" ADD CONSTRAINT "idea_ads_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_ads" ADD CONSTRAINT "idea_ads_idea" FOREIGN KEY ("workspace_id","idea_id") REFERENCES "public"."ideas"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idea_ads" ADD CONSTRAINT "idea_ads_ad" FOREIGN KEY ("workspace_id","ad_id") REFERENCES "public"."ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ideas" ADD CONSTRAINT "ideas_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_ad" FOREIGN KEY ("workspace_id","ad_id") REFERENCES "public"."ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ads_by_brand" ON "ads" USING btree ("workspace_id","brand_id");--> statement-breakpoint
CREATE INDEX "analyses_by_ad" ON "analyses" USING btree ("workspace_id","ad_id","created_at");--> statement-breakpoint
CREATE INDEX "idea_ads_by_ad" ON "idea_ads" USING btree ("workspace_id","ad_id");--> statement-breakpoint
CREATE INDEX "media_by_ad" ON "media" USING btree ("workspace_id","ad_id","position");