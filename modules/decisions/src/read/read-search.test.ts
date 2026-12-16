import { expect, test } from 'bun:test';
import { createFakeClock } from '@zgeoff/testing/clock';
import { createDecisions } from '../create-decisions.ts';
import { buildCountingIDSource } from '../test-utils/build-counting-id-source.ts';
import { buildFakeDecisionStore } from '../test-utils/build-fake-decision-store.ts';
import { buildFakeEncoder } from '../test-utils/build-fake-encoder.ts';
import { buildMockPlace } from '../test-utils/build-mock-place.ts';
import { buildMockVehicleRecordInput } from '../test-utils/build-mock-vehicle-record-input.ts';
import { buildStubWorkspace } from '../test-utils/build-stub-workspace.ts';
import type { Encoder } from '../types.ts';

function setupTest() {
  const errors: unknown[] = [];
  const clock = createFakeClock({ startMs: 1_780_000_000_000 });
  const encoder = buildFakeEncoder({ synonyms: { cars: 'vehicle', automobile: 'vehicle' } });

  const base = {
    store: buildFakeDecisionStore(),
    workspace: buildStubWorkspace({
      '/home/ada/src/kite': { kind: 'repo', repo: 'github.com/acme/kite', branch: 'retry-queue' },
      '/home/ada/src/elsewhere': { kind: 'repo', repo: 'github.com/acme/other', branch: 'main' },
    }),
    clock,
    newDecisionID: buildCountingIDSource(),
  };

  const semantic = {
    encoder,
    onError: (error: unknown) => {
      errors.push(error);
    },
  };

  return {
    ...base,
    clock,
    encoder,
    errors,
    semantic,
    keywordOnly: createDecisions(base),
    hybrid: createDecisions({ ...base, semantic }),
    withEncoder: (replacement: Encoder) =>
      createDecisions({ ...base, semantic: { ...semantic, encoder: replacement } }),
  };
}

test('it ranks by keywords alone and says keyword when no encoder is wired', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());

  const result = await ctx.keywordOnly.readSearch({ place: buildMockPlace(), query: 'vehicle' });

  expect(result).toStrictEqual({
    searchMode: 'keyword',
    unencoded: 0,
    hits: [expect.objectContaining({ decisionID: 'dec_1', holdsHere: true })],
  });
});

test('it finds a decision by a query in other words and says hybrid', async () => {
  const ctx = setupTest();

  await ctx.hybrid.record(buildMockVehicleRecordInput());

  const result = await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'cars' });

  expect(result).toStrictEqual({
    searchMode: 'hybrid',
    unencoded: 0,
    hits: [expect.objectContaining({ decisionID: 'dec_1', snippet: 'Staff park outside Safety' })],
  });
});

test('it finds a decision by a word of its trigger phrases', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput({ triggers: ['parking permit'] }));

  const result = await ctx.keywordOnly.readSearch({ place: buildMockPlace(), query: 'permit' });

  expect(result.hits.map((hit) => hit.decisionID)).toStrictEqual(['dec_1']);
});

test('it leaves out a decision whose meaning is below the similarity floor', async () => {
  const ctx = setupTest();

  await ctx.hybrid.record(buildMockVehicleRecordInput());

  const result = await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'lactose' });

  expect(result.hits).toStrictEqual([]);
});

test('it ranks a decision that both keywords and meaning find above one that only keywords find', async () => {
  const ctx = setupTest();

  await ctx.hybrid.record(
    buildMockVehicleRecordInput({ title: 'Vehicle noise', decision: 'x', why: 'y' }),
  );

  await ctx.hybrid.record(
    buildMockVehicleRecordInput({
      title: 'Vehicle',
      decision: 'Staff park outside the building on the far side of the long road',
      why: 'Safety from many things and for many other reasons stated at length',
    }),
  );

  const result = await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'vehicle' });

  expect(result.hits.map((hit) => hit.decisionID)).toStrictEqual(['dec_1', 'dec_2']);
});

test('it cuts to the limit after it merges the two rankings', async () => {
  const ctx = setupTest();

  await ctx.hybrid.record(
    buildMockVehicleRecordInput({ title: 'Vehicle policy', decision: 'a', why: 'b' }),
  );

  await ctx.hybrid.record(
    buildMockVehicleRecordInput({ title: 'Cars policy', decision: 'c', why: 'd' }),
  );

  await ctx.hybrid.record(
    buildMockVehicleRecordInput({ title: 'Boats policy', decision: 'e', why: 'f' }),
  );

  const result = await ctx.hybrid.readSearch({
    place: buildMockPlace(),
    query: 'cars vehicle',
    limit: 2,
  });

  expect(result.hits.map((hit) => hit.decisionID)).toStrictEqual(['dec_1', 'dec_2']);
});

test('it says a decision holds here only when its rung reaches the place', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());

  const result = await ctx.keywordOnly.readSearch({
    place: { cwd: '/home/ada/src/elsewhere', sessionID: 's2' },
    query: 'vehicle',
  });

  expect(result.hits.map((hit) => [hit.decisionID, hit.holdsHere])).toStrictEqual([
    ['dec_1', false],
  ]);
});

test('it searches only the current decisions unless asked for other states', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());

  await ctx.keywordOnly.retract({
    ...buildMockPlace(),
    agent: 'claude-code',
    decisionID: 'dec_1',
    version: 1,
    reason: 'The owner never said it.',
  });

  const [byDefault, withRetracted] = await Promise.all([
    ctx.keywordOnly.readSearch({ place: buildMockPlace(), query: 'vehicle' }),
    ctx.keywordOnly.readSearch({
      place: buildMockPlace(),
      query: 'vehicle',
      states: ['retracted'],
    }),
  ]);

  expect([byDefault.hits.length, withRetracted.hits.length]).toStrictEqual([0, 1]);
});

test('it encodes a decision at most once for each version', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());
  await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'vehicle' });
  await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'vehicle' });

  expect(ctx.encoder.calls.filter((call) => call.as === 'document')).toHaveLength(1);
});

test('it encodes the decisions with no vectors, 50 at most, and counts the rest as unencoded', async () => {
  const ctx = setupTest();

  for (let index = 0; index < 52; index += 1) {
    await ctx.keywordOnly.record(buildMockVehicleRecordInput({ title: `Policy ${String(index)}` }));
  }

  const result = await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'policy' });

  expect(result).toMatchObject({ searchMode: 'hybrid', unencoded: 2 });
});

test('it stops encoding after 2 seconds and counts what it left as unencoded', async () => {
  const ctx = setupTest();

  for (let index = 0; index < 5; index += 1) {
    await ctx.keywordOnly.record(buildMockVehicleRecordInput({ title: `Policy ${String(index)}` }));
  }

  const slow = buildFakeEncoder({
    onText: () => {
      ctx.clock.advance(1000);
    },
  });

  const result = await ctx
    .withEncoder(slow)
    .readSearch({ place: buildMockPlace(), query: 'policy' });

  expect(result.unencoded).toBe(3);
});

test('it still lists a decision that has no vector yet, by its keywords', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());

  const slow = buildFakeEncoder({
    onText: () => {
      ctx.clock.advance(5000);
    },
  });

  const result = await ctx
    .withEncoder(slow)
    .readSearch({ place: buildMockPlace(), query: 'vehicle' });

  expect(result.hits.map((hit) => hit.decisionID)).toStrictEqual(['dec_1']);
});

test('it ranks by keywords alone and says keyword-fallback when the encoder fails on the query', async () => {
  const ctx = setupTest();

  const failure = new Error('the encoder broke');

  await ctx.hybrid.record(buildMockVehicleRecordInput());

  const broken = {
    ...ctx.encoder,
    encode: (texts: readonly string[], as: 'query' | 'document') =>
      as === 'query' ? Promise.reject(failure) : ctx.encoder.encode(texts, as),
  };

  const result = await ctx
    .withEncoder(broken)
    .readSearch({ place: buildMockPlace(), query: 'vehicle' });

  expect(result).toMatchObject({
    searchMode: 'keyword-fallback',
    hits: [{ decisionID: 'dec_1' }],
  });
});

test('it reports the error of an encoder that fails on the query', async () => {
  const ctx = setupTest();

  const failure = new Error('the encoder broke');

  await ctx.hybrid.record(buildMockVehicleRecordInput());

  const broken = { ...ctx.encoder, encode: () => Promise.reject(failure) };

  await ctx.withEncoder(broken).readSearch({ place: buildMockPlace(), query: 'vehicle' });

  expect(ctx.errors).toStrictEqual([failure]);
});

test('it writes the vectors of a recorded decision when the write commits', async () => {
  const ctx = setupTest();

  await ctx.hybrid.record(buildMockVehicleRecordInput());

  const vectors = await ctx.store.readVectors();

  expect(vectors.map((entry) => [entry.decisionID, entry.version])).toStrictEqual([['dec_1', 1]]);
});

test('it writes the vectors of the new version when a decision is corrected', async () => {
  const ctx = setupTest();

  await ctx.hybrid.record(buildMockVehicleRecordInput());

  await ctx.hybrid.correct({
    ...buildMockPlace(),
    agent: 'claude-code',
    decisionID: 'dec_1',
    version: 1,
    changes: { title: 'Automobile policy' },
    reason: 'A better title.',
  });

  const vectors = await ctx.store.readVectors();

  expect(vectors.map((entry) => entry.version)).toStrictEqual([2]);
});

test('it keeps a recorded decision when the encoder fails, and encodes it at the next search', async () => {
  const ctx = setupTest();

  const failure = new Error('the encoder broke');

  const broken = { ...ctx.encoder, encode: () => Promise.reject(failure) };

  const recorded = await ctx.withEncoder(broken).record(buildMockVehicleRecordInput());
  const searched = await ctx.hybrid.readSearch({ place: buildMockPlace(), query: 'cars' });

  expect([recorded.kind, searched.hits.map((hit) => hit.decisionID)]).toStrictEqual([
    'recorded',
    ['dec_1'],
  ]);
});

test('it does not store a decision that finishes encoding after the 2 seconds are up', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(
    buildMockVehicleRecordInput({
      decision: 'Staff park outside the building on the far side of the long road',
    }),
  );

  const slow = buildFakeEncoder({
    chunkWords: 1,
    onText: () => {
      ctx.clock.advance(1000);
    },
  });

  const result = await ctx
    .withEncoder(slow)
    .readSearch({ place: buildMockPlace(), query: 'vehicle' });

  const vectors = await ctx.store.readVectors();

  expect([result.unencoded, vectors.length]).toStrictEqual([1, 0]);
});

test('it ranks by keywords and counts as unencoded a decision that finishes encoding after the 2 seconds are up', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());

  const slow = buildFakeEncoder({
    synonyms: { cars: 'vehicle' },
    onText: () => {
      ctx.clock.advance(2001);
    },
  });

  const result = await ctx.withEncoder(slow).readSearch({ place: buildMockPlace(), query: 'cars' });

  expect(result).toStrictEqual({ searchMode: 'hybrid', unencoded: 1, hits: [] });
});

test('it keeps the vectors of a decision that finishes encoding after the 2 seconds are up', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput());

  const slow = buildFakeEncoder({
    onText: () => {
      ctx.clock.advance(2001);
    },
  });

  await ctx.withEncoder(slow).readSearch({ place: buildMockPlace(), query: 'cars' });

  const vectors = await ctx.store.readVectors();

  expect(vectors).toBeArrayOfSize(1);
});

test('it goes on to the next decision when the encoder fails on one', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(buildMockVehicleRecordInput({ title: 'Broken policy' }));
  await ctx.keywordOnly.record(buildMockVehicleRecordInput({ title: 'Sound policy' }));

  const failure = new Error('the encoder broke on one text');

  const picky = {
    ...ctx.encoder,
    encode: (texts: readonly string[], as: 'query' | 'document') =>
      texts.some((text) => text.includes('Broken')) && as === 'document'
        ? Promise.reject(failure)
        : ctx.encoder.encode(texts, as),
  };

  const result = await ctx
    .withEncoder(picky)
    .readSearch({ place: buildMockPlace(), query: 'policy' });

  expect([result.unencoded, ctx.errors]).toStrictEqual([1, [failure]]);
});

test('it gives the chunk that matched as the snippet of a decision that only meaning finds', async () => {
  const ctx = setupTest();
  const chunked = buildFakeEncoder({ chunkWords: 4, synonyms: { sprinkle: 'irrigate' } });

  await ctx.withEncoder(chunked).record(
    buildMockVehicleRecordInput({
      title: 'Grounds',
      decision: 'Keep the path clear of snow ever',
      why: 'Irrigate saplings daily now',
    }),
  );

  const result = await ctx
    .withEncoder(chunked)
    .readSearch({ place: buildMockPlace(), query: 'sprinkle' });

  expect(result.hits.map((hit) => hit.snippet)).toStrictEqual(['Irrigate saplings daily now']);
});

test('it reads each hit from one version of the store when a correction lands during the search', async () => {
  const ctx = setupTest();

  await ctx.keywordOnly.record(
    buildMockVehicleRecordInput({ title: 'Use steel', decision: 'a', why: 'b' }),
  );

  let corrected = false;

  const racing = {
    ...ctx.store,
    readSnapshot: <Result>(
      work: (
        snapshot: Parameters<Parameters<typeof ctx.store.readSnapshot>[0]>[0],
      ) => Promise<Result>,
    ) =>
      ctx.store.readSnapshot((snapshot) =>
        work({
          ...snapshot,
          readLatest: async () => {
            const latest = await snapshot.readLatest();

            if (!corrected) {
              corrected = true;

              await ctx.keywordOnly.correct({
                ...buildMockPlace(),
                agent: 'claude-code',
                decisionID: 'dec_1',
                version: 1,
                changes: { title: 'Use cedar' },
                reason: 'A better material.',
              });
            }

            return latest;
          },
        }),
      ),
  };

  const result = await createDecisions({
    store: racing,
    workspace: ctx.workspace,
    clock: ctx.clock,
    newDecisionID: ctx.newDecisionID,
  }).readSearch({ place: buildMockPlace(), query: 'use' });

  expect(result.hits.map((hit) => [hit.title, hit.version, hit.snippet])).toStrictEqual([
    ['Use steel', 1, 'Use steel'],
  ]);
});
