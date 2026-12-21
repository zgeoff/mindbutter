import { copyFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import {
  ONNX_RUNTIME_LIBRARY,
  readONNXRuntimeLibraryPath,
} from '../adapters/encoder-onnx/src/index.ts';

// Builds the mindbutter binary into the output folder, with the model runtime's library in lib/
// beside it: `bun scripts/build-binary.ts [--entry <file>] [--outdir <folder>]`.
const repoDir = join(import.meta.dir, '..');

const args = parseArgs({
  options: {
    entry: { type: 'string', default: join(repoDir, 'apps/cli/src/compiled-main.ts') },
    outdir: { type: 'string', default: join(repoDir, 'apps/cli/dist') },
  },
});

const library = readONNXRuntimeLibraryPath(process.platform, process.arch);

if (library.kind === 'unsupported') {
  process.stderr.write(`${library.reason}\n`);
  process.exit(1);
}

const outfile = join(args.values.outdir, 'mindbutter');

// The binary embeds its source map, which keeps the source file names in a stack trace; the copy
// written beside it is not needed.
const built = await Bun.build({
  entrypoints: [args.values.entry],
  compile: { outfile },
  bytecode: true,
  format: 'esm',
  sourcemap: 'linked',
});

if (!built.success) {
  process.stderr.write(`${built.logs.map(String).join('\n')}\n`);
  process.exit(1);
}

await rm(`${outfile}.map`, { force: true });
await mkdir(join(args.values.outdir, 'lib'), { recursive: true });
await copyFile(library.path, join(args.values.outdir, 'lib', ONNX_RUNTIME_LIBRARY));

process.stdout.write(`Built ${outfile}.\n`);
