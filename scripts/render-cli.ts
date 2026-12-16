import { buildCLISnapshot } from '@zgeoff/orpc-cli';
import { buildCLIConfig } from '../apps/cli/src/build-cli-config.ts';
import { startTimer } from '../apps/cli/src/start-timer.ts';

const config = buildCLIConfig({
  afterOutput: () => {},
  appendHookLog: () => Promise.resolve(),
  env: {},
  readStdin: () => Promise.resolve(''),
  waitForStopSignal: () => Promise.resolve(),
  readLocalIndex: () => Promise.resolve(''),
  startTimer,
});

await Bun.write(new URL('../apps/cli/cli.json', import.meta.url), buildCLISnapshot(config));
