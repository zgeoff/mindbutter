import { expect, test } from 'bun:test';
import { buildRecordJSON } from './build-record-json.ts';

test('it builds JSON with no folder and no session', () => {
  const record = JSON.parse(buildRecordJSON());

  expect([record.cwd, record.sessionID]).toStrictEqual([undefined, undefined]);
});

test('it applies overrides on top of the defaults', () => {
  expect(JSON.parse(buildRecordJSON({ holds: 'repo' })).holds).toBe('repo');
});
