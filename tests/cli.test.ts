import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it, onTestFinished } from 'vitest';
import { explain, runCli } from '@/server/cli';

/** Програма з назвою claude, яка лише виконує цей рядок коду. */
async function claudeThat(does: string): Promise<string> {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'adforge-cli-'));
  onTestFinished(() => rm(folder, { recursive: true, force: true, maxRetries: 5 }));
  const line = `"${process.execPath}" -e "${does}"`;
  await writeFile(path.join(folder, 'claude.cmd'), `@${line}\r\n`);
  await writeFile(path.join(folder, 'claude'), `#!/bin/sh\nexec ${line}\n`, { mode: 0o755 });
  return folder;
}

it('спиняє Claude, коли час вийшов, і пояснює це людині', async () => {
  const started = Date.now();
  const { code, errors } = await runCli(['--print'], {
    timeout: 1000,
    env: { PATH: await claudeThat('setTimeout(() => {}, 30000)') },
  });
  expect(Date.now() - started).toBeLessThan(15_000);
  expect(explain(errors, code)).toBe('Claude не вклався в час. Спробуй ще раз.');
});

it('каже оновити Claude Code, якщо він застарий для потрібної моделі', () => {
  const refused =
    'API Error: 400 {"type":"error","error":{"type":"invalid_request_error","message":"Claude Code 2.1.109 does not support this model; version 2.1.280 or newer is required. Run \'claude update\', or update the Claude desktop app, then try again.","details":{"error_code":"claude_code_version_too_old"}}}';
  expect(explain(refused, 1)).toContain('виконай claude update');
});

it('не передає Claude того, що лишив по собі інший його запуск', async () => {
  const env = { CLAUDECODE: '1', CLAUDE_CODE_EFFORT_LEVEL: 'max', ADFORGE_TEST: 'так' };
  const names = Object.keys(env).join(',');
  const does = `console.log('${names}'.split(',').filter((name) => process.env[name]).join())`;
  const { output } = await runCli([], { env: { ...env, PATH: await claudeThat(does) } });
  expect(output.trim()).toBe('ADFORGE_TEST');
});
