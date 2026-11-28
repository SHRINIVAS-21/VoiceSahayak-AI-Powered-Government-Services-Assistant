import type { LanguageCode } from '../types';

export interface RecentQueryItem {
  id: string;
  text: string;
  language: LanguageCode;
  source: 'voice' | 'transcribe' | 'typed';
  createdAt: string;
}

export const MAX_RECENT_QUERIES = 5;

export function normalizeQueryText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, 500);
}

/**
 * Adds a voice/search intent to the recent list:
 * - Trims & bounds text to 500 chars
 * - Deduplicates case-insensitively (moving latest occurrence to top)
 * - Keeps at most MAX_RECENT_QUERIES (5) items
 */
export function addRecentQuery(
  existing: RecentQueryItem[],
  entry: {
    text: string;
    language: LanguageCode;
    source: 'voice' | 'transcribe' | 'typed';
    id?: string;
    createdAt?: string;
  }
): RecentQueryItem[] {
  const cleaned = normalizeQueryText(entry.text);
  if (!cleaned) return existing;

  const normalizedKey = cleaned.toLowerCase();
  const deduped = existing.filter(
    (item) => normalizeQueryText(item.text).toLowerCase() !== normalizedKey
  );

  const nextItem: RecentQueryItem = {
    id: entry.id || `rq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    text: cleaned,
    language: entry.language,
    source: entry.source,
    createdAt: entry.createdAt || new Date().toISOString(),
  };

  return [nextItem, ...deduped].slice(0, MAX_RECENT_QUERIES);
}

export function removeRecentQuery(
  existing: RecentQueryItem[],
  id: string
): RecentQueryItem[] {
  return existing.filter((item) => item.id !== id);
}
