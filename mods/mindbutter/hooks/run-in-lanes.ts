// Runs a task for each item, at most `laneCount` at once, in the items' order.
export async function runInLanes<Item>(
  items: readonly Item[],
  laneCount: number,
  task: (item: Item) => Promise<void>,
): Promise<void> {
  const queue = items.values();

  const lanes = Array.from({ length: laneCount }, async () => {
    // every lane takes its next item from the one queue
    for (const item of queue) {
      await task(item);
    }
  });

  await Promise.all(lanes);
}
