import { describe, expect, it } from 'vitest';
import { isPublicAddress, readSite } from '@/server/site';

describe('читаємо лише публічні адреси', () => {
  it.each(['8.8.8.8', '2606:4700:4700::1111'])('%s публічна', (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    'не адреса',
  ])('%s закрита', (address) => expect(isPublicAddress(address)).toBe(false));

  it('не ходить на імʼя, яке веде на цей компʼютер', async () => {
    expect(await readSite('localhost')).toEqual({ ok: false, reason: 'Сайт не відповів' });
  });
});
