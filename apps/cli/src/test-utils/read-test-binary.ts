import { join } from 'node:path';
import { readTemplate } from '@zgeoff/testing/fs';
import { $ } from 'bun';

const repoDir = join(import.meta.dir, '..', '..', '..', '..');
const buildScript = join(repoDir, 'scripts', 'build-binary.ts');
const entry = join(import.meta.dir, 'record-exit-main.ts');

// Resolves with the path of a compiled binary whose entry point records how the process exited, as
// the exit recorder says, before it runs the shipped entry point. It builds the binary once per
// change to Bun, the source or the build's config, and every test runs that one build.
export async function readTestBinary(): Promise<string> {
  const template = await readTemplate({
    // A new Bun builds a different binary from the same source.
    name: `mindbutter-binary-bun-${Bun.revision.slice(0, 12)}`,
    root: repoDir,
    inputs: [
      '{apps,services,modules,adapters,libs}/*/src/**',
      '{apps,services,modules,adapters,libs}/*/{package,tsconfig}.json',
      '{package,tsconfig,tsconfig.base}.json',
      'bunfig.toml',
      'bun.lock',
      'scripts/build-binary.ts',
    ],
    exclude: ['**/*.test.ts'],
    write: async (directory) => {
      await $`bun ${buildScript} --entry ${entry} --outdir ${directory}`.quiet();
    },
  });

  return join(template, 'mindbutter');
}
