import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ONNX_RUNTIME_LIBRARY } from './onnx-runtime-library.ts';

export type LibraryPath =
  | { readonly kind: 'found'; readonly path: string }
  | { readonly kind: 'unsupported'; readonly reason: string };

// The runtime library that onnxruntime-node installed for this host, which a compiled binary ships
// beside itself.
export function readONNXRuntimeLibraryPath(platform: string, arch: string): LibraryPath {
  if (platform !== 'linux' || arch !== 'x64') {
    return {
      kind: 'unsupported',
      reason: `The compiled binary is built only on linux-x64, and this host is ${platform}-${arch}.`,
    };
  }

  const packageDir = dirname(dirname(Bun.resolveSync('onnxruntime-node', import.meta.dir)));
  const path = join(packageDir, 'bin', 'napi-v6', 'linux', 'x64', ONNX_RUNTIME_LIBRARY);

  return existsSync(path)
    ? { kind: 'found', path }
    : { kind: 'unsupported', reason: `onnxruntime-node has no ${path}.` };
}
