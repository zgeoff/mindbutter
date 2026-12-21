import { expect, onTestFinished, test } from 'bun:test';
import { dirname, join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { loadONNXRuntime } from './load-onnx-runtime.ts';
import { readONNXRuntimeLibraryPath } from './read-onnx-runtime-library-path.ts';

function setupTest() {
  const folder = createTempDir('mindbutter-test-runtime');

  return { emptyDir: folder.path, readInstalled: () => readONNXRuntimeLibraryPath('linux', 'x64') };
}

test('it loads the runtime library that onnxruntime-node installed', () => {
  const ctx = setupTest();
  const installed = ctx.readInstalled();

  invariant(installed.kind === 'found', 'onnxruntime-node installed no linux-x64 runtime library');

  const loaded = loadONNXRuntime(dirname(installed.path));

  onTestFinished(() => {
    if (loaded.kind === 'loaded') {
      loaded.library.close();
    }
  });

  expect(loaded).toStrictEqual({ kind: 'loaded', library: expect.anything() });
});

test('it names the library path and keyword search when the folder has no runtime library', () => {
  const ctx = setupTest();

  expect(loadONNXRuntime(ctx.emptyDir)).toStrictEqual({
    kind: 'failed',
    reason: expect.toStartWith(
      `${join(ctx.emptyDir, 'libonnxruntime.so.1')} did not load, so search ranks by keywords only: `,
    ),
  });
});
