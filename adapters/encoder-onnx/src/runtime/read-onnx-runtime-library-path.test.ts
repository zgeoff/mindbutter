import { expect, test } from 'bun:test';
import { readONNXRuntimeLibraryPath } from './read-onnx-runtime-library-path.ts';

test('it finds libonnxruntime.so.1 in the linux-x64 folder of onnxruntime-node', () => {
  expect(readONNXRuntimeLibraryPath('linux', 'x64')).toStrictEqual({
    kind: 'found',
    path: expect.stringMatching(
      /\/onnxruntime-node\/bin\/napi-v6\/linux\/x64\/libonnxruntime\.so\.1$/u,
    ),
  });
});

test.each([
  ['darwin', 'arm64'],
  ['linux', 'arm64'],
])('it refuses %s-%s, where no binary is built', (platform, arch) => {
  expect(readONNXRuntimeLibraryPath(platform, arch)).toStrictEqual({
    kind: 'unsupported',
    reason: `The compiled binary is built only on linux-x64, and this host is ${platform}-${arch}.`,
  });
});
