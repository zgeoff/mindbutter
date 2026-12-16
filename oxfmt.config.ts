import config from '@zgeoff/oxfmt-config';
import { defineConfig } from 'oxfmt';

export default defineConfig({
  ...config,
  ignorePatterns: [
    ...config.ignorePatterns,

    // the hook stub that repo-sync delivers
    '.claude/hooks/**',

    // the design docs and decision records keep the wrapping their authors gave them
    'docs/decisions/**',
    'docs/design/**',

    // the snapshots that `bun run render` writes
    'libs/contract/openapi.json',
    'apps/cli/cli.json',
  ],
});
