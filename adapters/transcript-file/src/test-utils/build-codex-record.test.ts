import { expect, test } from 'bun:test';
import { buildCodexRecord } from './build-codex-record.ts';

test('it wraps the payload in a response item', () => {
  expect(buildCodexRecord({ type: 'message' })).toStrictEqual({
    type: 'response_item',
    payload: { type: 'message' },
  });
});
