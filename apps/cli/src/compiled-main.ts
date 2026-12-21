#!/usr/bin/env bun
import { dirname, join } from 'node:path';
import { loadONNXRuntime } from '@mindbutter/encoder-onnx';
import { isServeCommand } from './is-serve-command.ts';

// The entry point of the compiled binary, which ships the model runtime's library in lib/ beside
// itself. Only `serve` runs the encoder, so a hook skips the load.
const onnxRuntime = isServeCommand(process.argv.slice(2))
  ? loadONNXRuntime(join(dirname(process.execPath), 'lib'))
  : null;

if (onnxRuntime?.kind === 'failed') {
  process.stderr.write(`${onnxRuntime.reason}\n`);
}

// The CLI awaits its command at the top level, and a static import would run it, `serve` included,
// before the load above.
await import('./main.ts');
