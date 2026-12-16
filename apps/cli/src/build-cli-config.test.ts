import { expect, test } from 'bun:test';
import { buildCLISnapshot } from '@zgeoff/orpc-cli';
import committed from '../cli.json' with { type: 'json' };
import { buildCLIConfig } from './build-cli-config.ts';
import { startTimer } from './start-timer.ts';

test('it matches the committed snapshot, which `bun run render` writes', () => {
  const config = buildCLIConfig({
    afterOutput: () => {},
    appendHookLog: () => Promise.resolve(),
    env: {},
    readStdin: () => Promise.resolve(''),
    waitForStopSignal: () => Promise.resolve(),
    readLocalIndex: () => Promise.resolve(''),
    startTimer,
  });

  expect(
    JSON.parse(buildCLISnapshot(config)),
    'run `bun run render` at the repo root',
  ).toStrictEqual(committed);
});
