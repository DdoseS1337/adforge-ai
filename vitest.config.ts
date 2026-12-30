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
    // Тести малюють справжні картинки й ролики. Найдовший іде 20 секунд на вільному компʼютері,
    // а поруч зі складанням ролика чи сервером утричі довше.
    testTimeout: 90_000,
    hookTimeout: 30_000,
    expect: { poll: { timeout: 10_000 } },
    env: {
      DATABASE_URL: testDatabase(env.databaseUrl),
      DATABASE_OWNER_URL: testDatabase(env.databaseOwnerUrl),
      MEDIA_DIR: './data/test-media',
      ALLOWED_HOSTS: 'adforge.example',
      // Справжні сервери не потрібні: тести піднімають своїх.
      COMFY_BASE_URL: '',
      VOICE_BASE_URL: '',
    },
  },
});
