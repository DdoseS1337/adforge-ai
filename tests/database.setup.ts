import { rm } from 'node:fs/promises';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { env } from '../src/server/env';
import { migrateDatabase } from '../src/server/migrate';

/** Щоразу чиста база: міграції перевіряються разом із рештою тестів. */
export default async function setup(project: TestProject) {
  const { DATABASE_URL: appUrl, DATABASE_OWNER_URL: ownerUrl } = project.config.env;
  if (!appUrl || !ownerUrl) throw new Error('Не задано адресу тестової бази');
  const name = pg.escapeIdentifier(new URL(ownerUrl).pathname.slice(1));

  const admin = new pg.Client({ connectionString: env.databaseOwnerUrl });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error('База не відповідає. Запусти її: npm run db:up', { cause: error });
  }
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();
  await migrateDatabase(ownerUrl, appUrl);

  return () => rm('./data/test-media', { recursive: true, force: true });
}
