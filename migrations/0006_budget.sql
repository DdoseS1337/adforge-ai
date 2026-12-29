CREATE TABLE "spendings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"shot_id" uuid NOT NULL,
	"remote_id" text NOT NULL,
	"kind" text NOT NULL,
	"seconds" double precision NOT NULL,
	"cost_micro_usd" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "spendings_workspace_id_remote" UNIQUE("workspace_id","remote_id")
);
--> statement-breakpoint
ALTER TABLE "workspaces" ADD COLUMN "studio_limit_usd" numeric(14, 2) DEFAULT 10;--> statement-breakpoint
ALTER TABLE "spendings" ADD CONSTRAINT "spendings_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "spendings_by_day" ON "spendings" USING btree ("workspace_id","created_at");--> statement-breakpoint
-- Ті самі правила, що й у 0001_row_security.sql: простір бачить лише свої рядки, а зміни
-- будять відкриті сторінки.
ALTER TABLE "spendings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "spendings" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY own_workspace ON "spendings" USING (workspace_id = current_workspace()) WITH CHECK (workspace_id = current_workspace());--> statement-breakpoint
CREATE TRIGGER bump_revision AFTER INSERT OR UPDATE OR DELETE ON "spendings" FOR EACH STATEMENT EXECUTE FUNCTION bump_revision();--> statement-breakpoint
-- Журнал лише доповнюється: витраченого не змінити й не стерти разом із файлом.
REVOKE UPDATE, DELETE ON "spendings" FROM adforge_app;
