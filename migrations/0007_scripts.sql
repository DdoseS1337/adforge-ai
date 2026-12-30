CREATE TABLE "product_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"label" text NOT NULL,
	"sha256" text NOT NULL,
	"mime" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_photos_label" UNIQUE("workspace_id","product_id","label")
);
--> statement-breakpoint
CREATE TABLE "scripts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"idea_id" uuid,
	"words" jsonb NOT NULL,
	"verdict" text,
	"reason" text,
	"author" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "scripts_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "scripts_verdict" CHECK ("scripts"."verdict" in ('chosen', 'rejected')),
	CONSTRAINT "scripts_author" CHECK ("scripts"."author" in ('person', 'claude'))
);
--> statement-breakpoint
ALTER TABLE "shots" DROP CONSTRAINT "shots_kind";--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "price" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "link" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "about" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "rules" text DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "shots" ADD COLUMN "script_id" uuid;--> statement-breakpoint
ALTER TABLE "shots" ADD COLUMN "script_shot" integer;--> statement-breakpoint
ALTER TABLE "product_photos" ADD CONSTRAINT "product_photos_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_photos" ADD CONSTRAINT "product_photos_product" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."products"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scripts" ADD CONSTRAINT "scripts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scripts" ADD CONSTRAINT "scripts_product" FOREIGN KEY ("workspace_id","product_id") REFERENCES "public"."products"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scripts" ADD CONSTRAINT "scripts_idea" FOREIGN KEY ("workspace_id","idea_id") REFERENCES "public"."ideas"("workspace_id","id") ON DELETE set null ("idea_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "scripts_by_product" ON "scripts" USING btree ("workspace_id","product_id","created_at");--> statement-breakpoint
ALTER TABLE "shots" ADD CONSTRAINT "shots_script" FOREIGN KEY ("workspace_id","script_id") REFERENCES "public"."scripts"("workspace_id","id") ON DELETE set null ("script_id") ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shots_by_script" ON "shots" USING btree ("workspace_id","script_id");--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_rules" CHECK ("products"."rules" in ('none', 'medical'));--> statement-breakpoint
ALTER TABLE "shots" ADD CONSTRAINT "shots_kind" CHECK ("shots"."kind" in ('cutout', 'scene', 'tall', 'clip', 'ad', 'take', 'film'));--> statement-breakpoint
-- Ті самі правила, що й у 0001_row_security.sql: простір бачить лише свої рядки, а зміни
-- будять відкриті сторінки.
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['product_photos', 'scripts'] LOOP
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
