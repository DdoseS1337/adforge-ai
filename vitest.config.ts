import './scripts/load-env.ts';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { env } from './src/server/env.ts';

/** Тести працюють в окремій базі на тому самому сервері й під тими самими ролями. */
function testDatabase(url: string): string {
  const test = new URL(url);
  test.pathname = '/adforge_test';
  return test.href;
}

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/database.setup.ts'],
    // Секунди, яку дає Vitest, завантаженому компʼютеру замало.
    expect: { poll: { timeout: 10_000 } },
    env: {
      DATABASE_URL: testDatabase(env.databaseUrl),
      DATABASE_OWNER_URL: testDatabase(env.databaseOwnerUrl),
      MEDIA_DIR: './data/test-media',
      ALLOWED_HOSTS: 'adforge.example',
    },
  },
});
