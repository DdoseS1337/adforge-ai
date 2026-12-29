import { describe, expect, it } from 'vitest';
import { refusal } from '@/server/guard';

const request = (method: string, headers: Record<string, string>) =>
  ({ method, headers: new Headers(headers) }) as Request;

describe('хто може звертатися до застосунку', () => {
  it.each([
    ['GET', { host: '127.0.0.1:3100' }],
    ['POST', { host: 'localhost:3100', origin: 'http://localhost:3100' }],
    ['POST', { host: '127.0.0.1:3100' }],
    ['POST', { host: 'adforge.example', origin: 'https://adforge.example' }],
  ])('пускає %s %o', (method, headers) => {
    expect(refusal(request(method, headers))).toBeNull();
  });

  it.each([
    ['чужий хост, підмінений у DNS', 'GET', { host: 'evil.example:3100' }],
    ['без хоста', 'GET', {}],
    ['форма з чужого сайту', 'POST', { host: '127.0.0.1:3100', origin: 'https://evil.example' }],
    ['сторінка без походження', 'POST', { host: '127.0.0.1:3100', origin: 'null' }],
    [
      'інший порт цього компʼютера',
      'POST',
      { host: '127.0.0.1:3100', origin: 'http://127.0.0.1:8080' },
    ],
    ['міжсайтовий запит', 'POST', { host: '127.0.0.1:3100', 'sec-fetch-site': 'cross-site' }],
  ])('не пускає: %s', (_, method, headers) => {
    expect(refusal(request(method, headers as Record<string, string>))).not.toBeNull();
  });
});
