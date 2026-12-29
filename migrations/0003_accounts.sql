CREATE TABLE "account_ads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"creative_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"meta_creative_id" text NOT NULL,
	"name" text NOT NULL,
	"campaign" text NOT NULL,
	"objective" text NOT NULL,
	"status" text NOT NULL,
	"landing_url" text,
	"url_tags" text,
	CONSTRAINT "account_ads_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "account_ads_workspace_id_external" UNIQUE("workspace_id","external_id")
);
--> statement-breakpoint
CREATE TABLE "ad_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"name" text NOT NULL,
	"currency" text NOT NULL,
	"target_cost" numeric(14, 2),
	"read_until" date,
	"unseen_spend" numeric(14, 2) DEFAULT 0 NOT NULL,
	"synced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_accounts_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "ad_accounts_workspace_id_external" UNIQUE("workspace_id","external_id")
);
--> statement-breakpoint
CREATE TABLE "ad_days" (
	"workspace_id" uuid NOT NULL,
	"account_ad_id" uuid NOT NULL,
	"day" date NOT NULL,
	"spend" numeric(14, 2) NOT NULL,
	"impressions" integer NOT NULL,
	"clicks" integer NOT NULL,
	"purchases" integer NOT NULL,
	"revenue" numeric(14, 2) NOT NULL,
	"plays" integer NOT NULL,
	"thruplays" integer NOT NULL,
	CONSTRAINT "ad_days_workspace_id_account_ad_id_day_pk" PRIMARY KEY("workspace_id","account_ad_id","day")
);
--> statement-breakpoint
CREATE TABLE "creatives" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"ad_id" uuid NOT NULL,
	"file_key" text NOT NULL,
	"target_cost" numeric(14, 2),
	"cover_settled" boolean DEFAULT false NOT NULL,
	CONSTRAINT "creatives_workspace_id_id" UNIQUE("workspace_id","id"),
	CONSTRAINT "creatives_workspace_id_file" UNIQUE("workspace_id","account_id","file_key"),
	CONSTRAINT "creatives_workspace_id_ad" UNIQUE("workspace_id","ad_id")
);
--> statement-breakpoint
ALTER TABLE "account_ads" ADD CONSTRAINT "account_ads_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_ads" ADD CONSTRAINT "account_ads_creative" FOREIGN KEY ("workspace_id","creative_id") REFERENCES "public"."creatives"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_accounts" ADD CONSTRAINT "ad_accounts_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_days" ADD CONSTRAINT "ad_days_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_days" ADD CONSTRAINT "ad_days_account_ad" FOREIGN KEY ("workspace_id","account_ad_id") REFERENCES "public"."account_ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creatives" ADD CONSTRAINT "creatives_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creatives" ADD CONSTRAINT "creatives_account" FOREIGN KEY ("workspace_id","account_id") REFERENCES "public"."ad_accounts"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creatives" ADD CONSTRAINT "creatives_ad" FOREIGN KEY ("workspace_id","ad_id") REFERENCES "public"."ads"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_ads_by_creative" ON "account_ads" USING btree ("workspace_id","creative_id");--> statement-breakpoint
-- Ті самі правила, що й у 0001_row_security.sql: простір бачить лише свої рядки, а зміни
-- будять відкриті сторінки.
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['ad_accounts', 'creatives', 'account_ads', 'ad_days'] LOOP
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
