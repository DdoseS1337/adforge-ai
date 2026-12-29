-- Роль застосунку adforge_app створює scripts/migrate.ts: вона не власник таблиць
-- і не може обійти політики нижче.
GRANT USAGE ON SCHEMA public TO adforge_app;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO adforge_app;
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO adforge_app;
--> statement-breakpoint
-- Простір видаляють свідомо й не з інтерфейсу; розбори незмінні.
REVOKE DELETE ON workspaces FROM adforge_app;
--> statement-breakpoint
REVOKE UPDATE ON analyses FROM adforge_app;
--> statement-breakpoint
CREATE FUNCTION current_workspace() RETURNS uuid
LANGUAGE sql STABLE
RETURN nullif(current_setting('app.workspace_id', true), '')::uuid;
--> statement-breakpoint
CREATE FUNCTION bump_revision() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  UPDATE workspaces SET revision = revision + 1 WHERE id = current_workspace();
  RETURN NULL;
END;
$$;
--> statement-breakpoint
DO $$
DECLARE
  name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['brands', 'ads', 'media', 'analyses', 'ad_tags', 'ideas', 'idea_ads'] LOOP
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
