import { expect, test } from 'bun:test';
import { collectLog } from './collect-log.ts';

test('#collectLog joins the records and leaves every other file out', () => {
  const files = new Map([
    ['/s/log/run-1-start.json', 'start\n'],
    ['/s/lines.json', '{}'],
    ['/s/log/run-1-result.json', 'result\n'],
  ]);

  expect(collectLog(files)).toBe('start\nresult\n');
});
