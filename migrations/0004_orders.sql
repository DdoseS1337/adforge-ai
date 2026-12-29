CREATE TABLE "crms" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"connector" text NOT NULL,
	"tool" text NOT NULL,
	"query" text NOT NULL,
	"currency" text,
	"warning" text,
	"synced_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "order_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"day" date NOT NULL,
	"source" text NOT NULL,
	"medium" text NOT NULL,
	"campaign" text NOT NULL,
	"content" text NOT NULL,
	"orders" integer NOT NULL,
	"cancelled" integer NOT NULL,
	"revenue" numeric(14, 2) NOT NULL,
	CONSTRAINT "order_days_workspace_id_id" UNIQUE("workspace_id","id")
);
--> statement-breakpoint
CREATE TABLE "order_shares" (
	"workspace_id" uuid NOT NULL,
	"order_day_id" uuid NOT NULL,
	"account_ad_id" uuid NOT NULL,
	"share" double precision NOT NULL,
	"split" boolean NOT NULL,
	CONSTRAINT "order_shares_workspace_id_order_day_id_account_ad_id_pk" PRIMARY KEY("workspace_id","order_day_id","account_ad_id")
);
--> statement-breakpoint
CREATE TABLE "past_labels" (
	"workspace_id" uuid NOT NULL,
	"account_ad_id" uuid NOT NULL,
	"meta_creative_id" text NOT NULL,
	"until" date NOT NULL,
	"landing_url" text,
	"url_tags" text,
	CONSTRAINT "past_labels_workspace_id_account_ad_id_until_meta_creative_id_pk" PRIMARY KEY("workspace_id","account_ad_id","until","meta_creative_id")
);
--> statement-breakpoint
ALTER TABLE "ad_accounts" ADD COLUMN "labels_read_until" date;--> statement-breakpoint
ALTER TABLE "crms" ADD CONSTRAINT "crms_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_days" ADD CONSTRAINT "order_days_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_shares" ADD CONSTRAINT "order_shares_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_shares" ADD CONSTRAINT "order_shares_order_day" FOREIGN KEY ("workspace_id","order_day_id") REFERENCES "public"."order_days"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_shares" ADD CONSTRAINT "order_shares_account_ad" FOREIGN KEY ("workspace_id","account_ad_id") REFERENCES "public"."account_ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_labels" ADD CONSTRAINT "past_labels_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "past_labels" ADD CONSTRAINT "past_labels_account_ad" FOREIGN KEY ("workspace_id","account_ad_id") REFERENCES "public"."account_ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_days_by_day" ON "order_days" USING btree ("workspace_id","day");--> statement-breakpoint
CREATE INDEX "order_shares_by_ad" ON "order_shares" USING btree ("workspace_id","account_ad_id");--> statement-breakpoint
-- Ті самі правила, що й у 0001_row_security.sql: простір бачить лише свої рядки, а зміни
-- будять відкриті сторінки.
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['crms', 'order_days', 'order_shares', 'past_labels'] LOOP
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
