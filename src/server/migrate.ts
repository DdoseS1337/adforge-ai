import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/** Створює роль застосунку, якщо її ще немає, і накочує міграції від імені власника бази. */
export async function migrateDatabase(ownerUrl: string, appUrl: string) {
  const app = new URL(appUrl);
  if (app.username !== 'adforge_app') {
    throw new Error('Застосунок має працювати під роллю adforge_app: їй видано права в міграціях');
  }

  const client = new pg.Client({ connectionString: ownerUrl });
  await client.connect();
  try {
    const role = await client.query("select from pg_roles where rolname = 'adforge_app'");
    const verb = role.rowCount ? 'ALTER' : 'CREATE';
    await client.query(
      `${verb} ROLE adforge_app LOGIN PASSWORD ${client.escapeLiteral(decodeURIComponent(app.password))}
       NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`,
    );
    await migrate(drizzle(client), { migrationsFolder: 'migrations' });
  } finally {
    await client.end();
  }
}
