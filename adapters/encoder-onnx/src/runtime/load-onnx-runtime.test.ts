import { expect, test } from 'bun:test';
import { dirname } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { loadONNXRuntime } from './load-onnx-runtime.ts';
import { readONNXRuntimeLibraryPath } from './read-onnx-runtime-library-path.ts';

test('it loads the runtime library that onnxruntime-node installed', () => {
  const library = readONNXRuntimeLibraryPath('linux', 'x64');

  invariant(library.kind === 'found', 'onnxruntime-node installed no linux-x64 runtime library');

  const loaded = loadONNXRuntime(dirname(library.path));

  expect(loaded).toStrictEqual({ kind: 'loaded', library: expect.anything() });
});

test('it names the library path and keyword search when the folder has no runtime library', () => {
  const folder = createTempDir('mindbutter-test-runtime');

  expect(loadONNXRuntime(folder.path)).toStrictEqual({
    kind: 'failed',
    reason: expect.stringMatching(
      new RegExp(
        `^${folder.path}/libonnxruntime\\.so\\.1 did not load, so search ranks by keywords only: `,
        'u',
      ),
    ),
  });
});
