import type { PhraseSpan } from '../types.ts';

const EXCERPT_LENGTH = 200;

// Up to 200 characters of the text around the span, centred on it, on one line.
export function buildExcerpt(text: string, span: Pick<PhraseSpan, 'start' | 'end'>): string {
  const length = span.end - span.start;
  const start = Math.max(0, span.start - Math.floor((EXCERPT_LENGTH - length) / 2));

  return text
    .slice(start, start + EXCERPT_LENGTH)
    .replaceAll(/\s+/gu, ' ')
    .trim();
}
