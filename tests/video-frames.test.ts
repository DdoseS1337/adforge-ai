import { expect, it } from 'vitest';
import { frameTimes } from '@/ui/video-frames';

it('початок відео бере щільніше, бо там хук', () => {
  expect(frameTimes(30).slice(0, 4)).toEqual([0.1, 1, 2, 3]);
});

it.each([0.5, 2, 6, 15, 60, 600])(
  'відео %s с: кадри за порядком і в межах тривалості',
  (length) => {
    const times = frameTimes(length);
    expect(times.length).toBeGreaterThan(0);
    expect(times.length).toBeLessThanOrEqual(8);
    expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
    expect(times.at(-1)).toBeLessThan(length);
  },
);
