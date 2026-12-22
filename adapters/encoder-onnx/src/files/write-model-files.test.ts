import { expect, onTestFinished, test } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { buildSHA256 } from './build-sha256.ts';
import type { ModelFile } from './model-files.ts';
import { writeModelFiles } from './write-model-files.ts';

function setupTest() {
  const folder = createTempDir('model-files');
  const requests: string[] = [];

  const served = new Map<string, string>();

  const server = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    fetch: (request) => {
      const path = new URL(request.url).pathname;

      requests.push(path);

      const body = served.get(path);

      return body === undefined ? new Response('no', { status: 404 }) : new Response(body);
    },
  });

  onTestFinished(async () => {
    await server.stop(true);
  });

  const buildFile = (
    path: string,
    body: string,
    sha256 = buildSHA256(new TextEncoder().encode(body)),
  ) => {
    served.set(`/${path}`, body);

    return { path, url: `${server.url.origin}/${path}`, sha256 } satisfies ModelFile;
  };

  return { directory: join(folder.path, 'model'), requests, served, buildFile };
}

test('it downloads each file into the folder, with its folders', async () => {
  const ctx = setupTest();
  const file = ctx.buildFile('onnx/model.onnx', 'weights');

  const written = await writeModelFiles(ctx.directory, [file]);
  const text = await Bun.file(join(ctx.directory, 'onnx/model.onnx')).text();

  expect([written, text]).toStrictEqual([[join(ctx.directory, 'onnx/model.onnx')], 'weights']);
});

test('it downloads no file that is in place with its checksum', async () => {
  const ctx = setupTest();
  const file = ctx.buildFile('tokenizer.json', '{}');

  await writeModelFiles(ctx.directory, [file]);
  await writeModelFiles(ctx.directory, [file]);

  expect(ctx.requests).toStrictEqual(['/tokenizer.json']);
});

test('it downloads a file again that is in place with another checksum', async () => {
  const ctx = setupTest();
  const file = ctx.buildFile('tokenizer.json', '{}');

  await Bun.write(join(ctx.directory, 'tokenizer.json'), 'damaged');

  await writeModelFiles(ctx.directory, [file]);

  const text = await Bun.file(join(ctx.directory, 'tokenizer.json')).text();

  expect(text).toBe('{}');
});

test('it refuses a download whose checksum differs, and leaves no file behind', async () => {
  const ctx = setupTest();
  const file = ctx.buildFile('tokenizer.json', '{}', 'a'.repeat(64));
  const written = writeModelFiles(ctx.directory, [file]);

  await expect(written).rejects.toMatchObject({ code: 'CHECKSUM_MISMATCH' });

  await written.catch(() => null);

  const left = await readdir(ctx.directory);

  expect(left).toStrictEqual([]);
});

test('it refuses a download that the server answers with an error', async () => {
  const ctx = setupTest();
  const file = ctx.buildFile('tokenizer.json', '{}');

  ctx.served.delete('/tokenizer.json');

  const written = writeModelFiles(ctx.directory, [file]);

  await written.catch(() => null);

  await expect(written).rejects.toMatchObject({ code: 'DOWNLOAD_FAILED' });
});

test('it puts a whole file in place when two downloads of it run at once', async () => {
  const ctx = setupTest();
  const file = ctx.buildFile('tokenizer.json', '{"vocab":[]}');

  const written = Promise.all([
    writeModelFiles(ctx.directory, [file]),
    writeModelFiles(ctx.directory, [file]),
  ]);

  await written.catch(() => null);

  const text = await Bun.file(join(ctx.directory, 'tokenizer.json')).text();

  await expect(written).resolves.toBeArrayOfSize(2);

  expect(text).toBe('{"vocab":[]}');
});
