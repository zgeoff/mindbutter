import { expect, onTestFinished, test } from 'bun:test';
import { join } from 'node:path';
import { resolveEncoderContract } from '@mindbutter/decisions/test-utils/resolve-encoder-contract';
import { createTempDir } from '@zgeoff/testing/fs';
import invariant from 'tiny-invariant';
import { buildSHA256 } from './files/build-sha256.ts';
import { resolveModelDir } from './files/resolve-model-dir.ts';
import { startONNXEncoder } from './start-onnx-encoder.ts';
import { probeModelPresent } from './test-utils/probe-model-present.ts';

const isModelMissing = !(await probeModelPresent(process.env));

async function setupTest() {
  const started = await startONNXEncoder(resolveModelDir(process.env) ?? '');

  invariant(started.kind === 'started', 'the model files are in place');
  onTestFinished(() => started.encoder.stop());

  return { encoder: started.encoder };
}

test.skipIf(isModelMissing).each(resolveEncoderContract())(
  '#startONNXEncoder %s',
  async (_title, check) => {
    const ctx = await setupTest();

    await check(ctx.encoder);
  },
);

test.skipIf(isModelMissing)('it encodes each text as 768 numbers', async () => {
  const ctx = await setupTest();
  const [vector] = await ctx.encoder.encode(['Ana cannot digest lactose'], 'document');

  expect(vector?.length).toBe(768);
});

test.skipIf(isModelMissing)(
  'it encodes a query differently from the same text as a document',
  async () => {
    const ctx = await setupTest();
    const [asQuery] = await ctx.encoder.encode(['Ana cannot digest lactose'], 'query');
    const [asDocument] = await ctx.encoder.encode(['Ana cannot digest lactose'], 'document');

    expect(asQuery).not.toStrictEqual(asDocument);
  },
);

test.skipIf(isModelMissing)('it puts a paraphrase nearer than an unrelated text', async () => {
  const ctx = await setupTest();
  const [query] = await ctx.encoder.encode(['which foods make Ana ill'], 'query');

  const [paraphrase, unrelated] = await ctx.encoder.encode(
    [
      'Ana cannot digest lactose, so no milk or soft cheese',
      'The boiler service is booked for the 14th',
    ],
    'document',
  );

  const similarity = (vector: Float32Array | undefined) =>
    query?.reduce((sum, value, index) => sum + value * (vector?.[index] ?? 0), 0) ?? 0;

  expect(similarity(paraphrase)).toBeGreaterThan(similarity(unrelated));
});

test.skipIf(isModelMissing)(
  'it splits a text of more than 510 tokens at sentence ends',
  async () => {
    const ctx = await setupTest();

    const chunks = ctx.encoder.splitText('The boiler hums quietly. '.repeat(300));

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks).toSatisfyAll((chunk) => typeof chunk === 'string' && chunk.endsWith('quietly.'));
  },
);

test('it starts no encoder and names the file when a model file is missing', async () => {
  const folder = createTempDir('model-dir');

  const started = await startONNXEncoder(folder.path, [
    { path: 'tokenizer.json', url: 'https://example.test/x', sha256: 'a'.repeat(64) },
  ]);

  expect(started).toStrictEqual({
    kind: 'unavailable',
    reason: `${join(folder.path, 'tokenizer.json')} is missing. Run \`bun run models\` to fetch the model files.`,
  });
});

test('it starts no encoder and names the file when a model file has another checksum', async () => {
  const folder = createTempDir('model-dir');

  await Bun.write(join(folder.path, 'tokenizer.json'), '{}');

  const started = await startONNXEncoder(folder.path, [
    {
      path: 'tokenizer.json',
      url: 'https://example.test/x',
      sha256: buildSHA256(new TextEncoder().encode('other')),
    },
  ]);

  expect(started).toStrictEqual({
    kind: 'unavailable',
    reason: `${join(folder.path, 'tokenizer.json')} does not have the pinned SHA-256. Run \`bun run models\` to fetch the model files.`,
  });
});

test('it starts no encoder when files with the right checksums are not a model', async () => {
  const folder = createTempDir('model-dir');

  await Bun.write(join(folder.path, 'tokenizer.json'), '{}');

  const started = await startONNXEncoder(folder.path, [
    {
      path: 'tokenizer.json',
      url: 'https://example.test/x',
      sha256: buildSHA256(new TextEncoder().encode('{}')),
    },
  ]);

  expect(started).toMatchObject({ kind: 'unavailable' });
});
