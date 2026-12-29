import { randomUUID } from 'node:crypto';
import type { AdCard } from '@/domain/ad';
import { type Analysis, analysisSchema, type IdeaInput } from '@/domain/analysis';
import { DIMENSIONS, type Tags } from '@/domain/taxonomy';
import { createWorkspace } from '@/server/workspaces';

/** Свій простір на кожен тест, тому тести не заважають один одному. */
export const newWorkspace = (name = `Тест ${randomUUID().slice(0, 8)}`) =>
  createWorkspace({ name });

export const sampleIdea = (changes: Partial<IdeaInput> = {}): IdeaInput => ({
  title: 'Замір на балконі',
  product: '',
  hookText: '',
  scene: '',
  offer: '',
  cta: '',
  why: '',
  ...changes,
});

export function sampleAnalysis(changes: Partial<Analysis> = {}, tags: Tags = {}): Analysis {
  return analysisSchema.parse({
    summary: 'Кружка на світлому тлі',
    whyItMayWork: 'Одразу видно товар і ціну',
    take: 'Показати товар і ціну в одному кадрі',
    ...changes,
    tags: Object.fromEntries(
      DIMENSIONS.map((dimension) => {
        const value = tags[dimension] ?? null;
        return [dimension, { value, evidence: value ? 'видно в кадрі' : '' }];
      }),
    ),
  });
}

let counter = 0;

export function sampleAd(changes: Partial<AdCard> = {}): AdCard {
  counter += 1;
  return {
    id: `ad-${counter}`,
    no: counter,
    brand: null,
    source: 'meta',
    link: null,
    externalId: null,
    title: '',
    copies: null,
    startedAt: null,
    lastSeenAt: '2026-12-01',
    endedAt: null,
    days: null,
    starred: false,
    addedAt: '2026-11-01',
    accountId: null,
    copyText: '',
    note: '',
    cover: null,
    hasVideo: false,
    tags: {},
    analyzed: true,
    summary: null,
    headline: null,
    offer: null,
    advertiser: null,
    ...changes,
  };
}

/** Оголошення так, як його віддає пошук у бібліотеці Meta. */
export const libraryAd = (
  id: string,
  start: string,
  title: string | null = 'Термокружка −20%',
) => ({
  id,
  page_id: 100200300400500,
  page_name: 'Північ',
  ad_creative_link_title: title,
  ad_delivery_start_time: Date.parse(start) / 1000,
  ad_snapshot_url: `https://www.facebook.com/ads/library/?id=${id}`,
});

export const libraryAnswer = (ads: object[], total = ads.length) =>
  JSON.stringify({ results: JSON.stringify({ estimated_total_count: total, ads }) });
