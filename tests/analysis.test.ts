import { describe, expect, it } from 'vitest';
import { analysisSchema } from '@/domain/analysis';
import { DIMENSIONS, isDimension, isValue, valueKeys, valueLabel } from '@/domain/taxonomy';
import { sampleAnalysis } from './helpers';

describe('розбір', () => {
  it('приймає чесне «не видно»', () => {
    const { tags } = sampleAnalysis();
    expect(Object.values(tags).every((tag) => tag.value === null)).toBe(true);
  });

  it('не приймає мітку без доказу', () => {
    const analysis = sampleAnalysis({}, { hook: 'question' });
    const result = analysisSchema.safeParse({
      ...analysis,
      tags: { ...analysis.tags, hook: { value: 'question', evidence: ' ' } },
    });
    expect(result.error?.issues[0]?.path).toEqual(['tags', 'hook', 'evidence']);
  });

  it('не приймає мітку поза словником', () => {
    const analysis = sampleAnalysis();
    const tags = { ...analysis.tags, angle: { value: 'магія', evidence: 'є' } };
    expect(analysisSchema.safeParse({ ...analysis, tags }).success).toBe(false);
  });

  it('не приймає дату в іншому форматі', () => {
    expect(analysisSchema.safeParse({ ...sampleAnalysis(), startedAt: '17.11.2026' }).success).toBe(
      false,
    );
  });
});

describe('словник', () => {
  it('кожне значення має назву й визначення', () => {
    for (const dimension of DIMENSIONS) {
      const labels = valueKeys(dimension).map((value) => valueLabel(dimension, value));
      expect(new Set(labels).size, dimension).toBe(labels.length);
      expect(labels.every(Boolean), dimension).toBe(true);
    }
  });

  it('не плутає значення з властивостями обʼєкта', () => {
    expect(isDimension('constructor')).toBe(false);
    expect(isValue('hook', 'toString')).toBe(false);
  });
});
