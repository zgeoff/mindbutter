import { dlopen } from 'bun:ffi';
import type { Library } from 'bun:ffi';
import { join } from 'node:path';
import { ONNX_RUNTIME_LIBRARY } from './onnx-runtime-library.ts';

const symbols = { OrtGetApiBase: { args: [], returns: 'ptr' } } as const;

export type RuntimeLoad =
  | { readonly kind: 'loaded'; readonly library: Library<typeof symbols> }
  | { readonly kind: 'failed'; readonly reason: string };

// Loads the runtime library from `libraryDir` into the process. The binding that a compiled binary
// unpacks to a temp folder can't find the library beside itself, and the system loader then reuses
// this copy by its soname. Keep the returned library for the life of the process.
export function loadONNXRuntime(libraryDir: string): RuntimeLoad {
  const path = join(libraryDir, ONNX_RUNTIME_LIBRARY);

  try {
    return { kind: 'loaded', library: dlopen(path, symbols) };
  } catch (error) {
    return {
      kind: 'failed',
      reason: `${path} did not load, so search ranks by keywords only: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
