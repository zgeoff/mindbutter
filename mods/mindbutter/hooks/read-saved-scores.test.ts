import { expect, test } from 'bun:test';
import { readSavedScores } from './read-saved-scores.ts';
import { buildFileAPI } from './test-utils/build-file-api.ts';

test('it reads the scores and passes over anything else', async () => {
  const $ = buildFileAPI(
    new Map([['/scores.json', new TextEncoder().encode('{"u1":0.4,"u2":7,"u3":null}')]]),
  );

  const saved = await readSavedScores($, '/scores.json');

  expect(saved).toStrictEqual({ scores: { u1: 0.4 }, isReadable: true });
});
