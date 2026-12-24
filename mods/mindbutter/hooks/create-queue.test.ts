import { expect, test } from 'bun:test';
import { createQueue } from './create-queue.ts';

test('it starts a task only when the one before it has ended', async () => {
  const serialize = createQueue();
  const events: string[] = [];
  const gate = Promise.withResolvers<null>();

  const first = serialize(async () => {
    await gate.promise;

    events.push('first');
  });

  const second = serialize(() => {
    events.push('second');

    return Promise.resolve();
  });

  gate.resolve(null);

  await Promise.all([first, second]);

  expect(events).toStrictEqual(['first', 'second']);
});

test('it runs the next task after one that failed', async () => {
  const serialize = createQueue();
  const failed = serialize(() => Promise.reject(new Error('full disk')));
  const next = serialize(() => Promise.resolve('ran'));

  const settled = await Promise.allSettled([failed, next]);

  expect(settled).toMatchObject([{ status: 'rejected' }, { status: 'fulfilled', value: 'ran' }]);
});
