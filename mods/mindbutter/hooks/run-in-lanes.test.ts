import { expect, test } from 'bun:test';
import { runInLanes } from './run-in-lanes.ts';

test('it runs every item once, never more than the lanes at once', async () => {
  const done: number[] = [];
  let running = 0;
  let most = 0;

  await runInLanes([1, 2, 3, 4, 5], 2, async (item) => {
    running += 1;
    most = Math.max(most, running);

    await Promise.resolve();

    running -= 1;

    done.push(item);
  });

  expect({ done, most }).toStrictEqual({ done: [1, 2, 3, 4, 5], most: 2 });
});
