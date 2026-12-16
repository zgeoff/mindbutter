import { expect } from 'bun:test';
import type { Encoder } from '../types.ts';

type ContractCase = readonly [title: string, check: (encoder: Encoder) => Promise<void>];

// The checks that every Encoder adapter passes, the fake and encoder-onnx alike.
export function resolveEncoderContract(): ContractCase[] {
  return [
    [
      'encodes each text as a unit vector, in the order given',
      async (encoder) => {
        const vectors = await encoder.encode(
          ['The boiler service is booked for the 14th', 'Ana cannot digest lactose'],
          'document',
        );

        expect(vectors.map((vector) => vector.length)).toSatisfyAll(
          (length) => typeof length === 'number' && length >= 256,
        );

        expect(vectors.map((vector) => Math.hypot(...vector))).toStrictEqual([
          expect.toBeWithin(0.999, 1.001),
          expect.toBeWithin(0.999, 1.001),
        ]);
      },
    ],
    [
      'encodes the same text the same way each time',
      async (encoder) => {
        const [first] = await encoder.encode(['Ana cannot digest lactose'], 'document');
        const [second] = await encoder.encode(['Ana cannot digest lactose'], 'document');

        expect(first).toStrictEqual(second);
      },
    ],
    [
      'encodes a text beside others as it encodes it alone',
      async (encoder) => {
        const [alone] = await encoder.encode(['Ana cannot digest lactose'], 'document');

        const [batched] = await encoder.encode(
          ['Ana cannot digest lactose', 'The car insurance renews in March'],
          'document',
        );

        expect(batched).toStrictEqual(alone);
      },
    ],
    [
      'returns no vector for no text',
      async (encoder) => {
        const vectors = await encoder.encode([], 'query');

        expect(vectors).toStrictEqual([]);
      },
    ],
    [
      'keeps a short text as one chunk',
      (encoder) => {
        expect(encoder.splitText('Ana cannot digest lactose')).toStrictEqual([
          'Ana cannot digest lactose',
        ]);

        return Promise.resolve();
      },
    ],
    [
      'splits a text longer than it reads whole into several chunks that are none empty',
      (encoder) => {
        const chunks = encoder.splitText('The boiler hums. '.repeat(200));

        expect(chunks.length).toBeGreaterThan(1);
        expect(chunks).toSatisfyAll((chunk) => typeof chunk === 'string' && chunk.trim() !== '');

        return Promise.resolve();
      },
    ],
  ];
}
