import { expect, test } from 'bun:test';
import { buildMockTranscriptRead } from './build-mock-transcript-read.ts';

test('it builds a read of the first 100 bytes by default', () => {
  expect(buildMockTranscriptRead(['text'])).toStrictEqual({
    kind: 'read',
    texts: ['text'],
    from: 0,
    to: 100,
    size: 100,
  });
});

test('it takes the range and size it is given', () => {
  expect(buildMockTranscriptRead([], { from: 10, to: 20, size: 30 })).toMatchObject({
    from: 10,
    to: 20,
    size: 30,
  });
});
