CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"phrase" text DEFAULT '' NOT NULL,
	"see_through" boolean DEFAULT false NOT NULL,
	"warning" text,
	"photo_sha256" text NOT NULL,
	"photo_mime" text NOT NULL,
	"cutout_sha256" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "products_workspace_id_photo" UNIQUE("workspace_id","photo_sha256")
);
--> statement-breakpoint
CREATE TABLE "scenes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"words" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"idea_id" uuid,
	"parent_id" uuid,
	"kind" text NOT NULL,
	"format" text,
	"recipe" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"prompt" text,
	"seed" integer NOT NULL,
	"graph" text,
	"key" text NOT NULL,
	"status" text DEFAULT 'waiting' NOT NULL,
	"sends" integer DEFAULT 0 NOT NULL,
	"remote_id" text,
	"sent_at" timestamp with time zone,
	"error" text,
	"sha256" text,
	"mime" text,
	"bytes" integer,
	"width" integer,
	"height" integer,
	"seconds" double precision,
	"cost_micro_usd" integer,
	"verdict" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shots_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "shots_workspace_id_key" UNIQUE("workspace_id","key"),
	CONSTRAINT "shots_kind" CHECK ("shots"."kind" in ('cutout', 'scene', 'tall', 'clip', 'ad')),
	CONSTRAINT "shots_format" CHECK ("shots"."format" in ('1x1', '4x5', '9x16')),
	CONSTRAINT "shots_status" CHECK ("shots"."status" in ('waiting', 'sending', 'running', 'done', 'failed', 'unknown', 'canceled')),
	CONSTRAINT "shots_verdict" CHECK ("shots"."verdict" in ('accepted', 'rejected')),
	CONSTRAINT "shots_done_has_file" CHECK ("shots"."status" <> 'done' or "shots"."sha256" is not null)
);
--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scenes" ADD CONSTRAINT "scenes_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shots" ADD CONSTRAINT "shots_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shots" ADD CONSTRAINT "shots_product" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."products"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shots" ADD CONSTRAINT "shots_idea" FOREIGN KEY ("workspace_id","idea_id") REFERENCES "public"."ideas"("workspace_id","id") ON DELETE set null ("idea_id") ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shots" ADD CONSTRAINT "shots_parent" FOREIGN KEY ("workspace_id","parent_id") REFERENCES "public"."shots"("workspace_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shots_by_product" ON "shots" USING btree ("workspace_id","product_id","created_at");--> statement-breakpoint
CREATE INDEX "shots_open" ON "shots" USING btree ("workspace_id") WHERE "shots"."status" in ('waiting', 'sending', 'running');--> statement-breakpoint
-- Ті самі правила, що й у 0001_row_security.sql: простір бачить лише свої рядки, а зміни
-- будять відкриті сторінки.
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['products', 'scenes', 'shots'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', name);
    EXECUTE format(
      'CREATE POLICY own_workspace ON %I USING (workspace_id = current_workspace()) WITH CHECK (workspace_id = current_workspace())',
      name
    );
    EXECUTE format(
      'CREATE TRIGGER bump_revision AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH STATEMENT EXECUTE FUNCTION bump_revision()',
      name
    );
  END LOOP;
END;
$$;
