CREATE TABLE "trials" (
	"workspace_id" uuid NOT NULL,
	"idea_id" uuid NOT NULL,
	"question" text NOT NULL,
	"target" numeric(14, 2) NOT NULL,
	"budget" numeric(14, 2) NOT NULL,
	"currency" text NOT NULL,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text,
	"facts" jsonb,
	"decided_at" timestamp with time zone,
	CONSTRAINT "trials_workspace_id_idea_id_pk" PRIMARY KEY("workspace_id","idea_id"),
	CONSTRAINT "trials_sums" CHECK ("trials"."target" > 0 and "trials"."budget" > 0),
	CONSTRAINT "trials_outcome" CHECK ("trials"."outcome" in ('works', 'fails', 'unclear')),
	CONSTRAINT "trials_decided" CHECK (num_nulls("trials"."outcome", "trials"."facts", "trials"."decided_at") in (0, 3))
);
--> statement-breakpoint
ALTER TABLE "trials" ADD CONSTRAINT "trials_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trials" ADD CONSTRAINT "trials_idea" FOREIGN KEY ("workspace_id","idea_id") REFERENCES "public"."ideas"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Ті самі правила, що й у 0001_row_security.sql: простір бачить лише свої рядки, а зміни
-- будять відкриті сторінки.
ALTER TABLE "trials" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trials" FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY own_workspace ON "trials" USING (workspace_id = current_workspace()) WITH CHECK (workspace_id = current_workspace());--> statement-breakpoint
CREATE TRIGGER bump_revision AFTER INSERT OR UPDATE OR DELETE ON "trials" FOR EACH STATEMENT EXECUTE FUNCTION bump_revision();
