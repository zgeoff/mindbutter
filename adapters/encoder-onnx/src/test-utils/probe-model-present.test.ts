import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { MODEL_FILES } from '../files/model-files.ts';
import { probeModelPresent } from './probe-model-present.ts';

test('it finds no model when the environment names no folder', async () => {
  const present = await probeModelPresent({});

  expect(present).toBe(false);
});

test('it finds no model in a folder that holds only some of the files', async () => {
  const folder = createTempDir('model-present');

  await Bun.write(join(folder.path, 'tokenizer.json'), '{}');

  const present = await probeModelPresent({ MINDBUTTER_MODEL_DIR: folder.path });

  expect(present).toBe(false);
});

test('it finds the model when the folder holds every file', async () => {
  const folder = createTempDir('model-present');

  for (const file of MODEL_FILES) {
    await Bun.write(join(folder.path, file.path), 'x');
  }

  const present = await probeModelPresent({ MINDBUTTER_MODEL_DIR: folder.path });

  expect(present).toBe(true);
});
