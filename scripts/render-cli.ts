import { buildCLISnapshot } from '@zgeoff/orpc-cli';
import { buildCLIConfig } from '../apps/cli/src/build-cli-config.ts';

const config = buildCLIConfig({
  env: {},
  readStdin: () => Promise.resolve(''),
  waitForStopSignal: () => Promise.resolve(),
  writeLog: (text) => {
    process.stderr.write(text);
  },
});

await Bun.write(new URL('../apps/cli/cli.json', import.meta.url), buildCLISnapshot(config));
