import { expect, test } from 'bun:test';
import { buildRecordJSON } from './build-record-json.ts';

test('it builds JSON with no folder and no session', () => {
  expect(JSON.parse(buildRecordJSON())).not.toContainAnyKeys(['cwd', 'sessionID']);
});

test('it applies overrides on top of the defaults', () => {
  expect(JSON.parse(buildRecordJSON({ holds: 'repo' }))).toMatchObject({ holds: 'repo' });
});
