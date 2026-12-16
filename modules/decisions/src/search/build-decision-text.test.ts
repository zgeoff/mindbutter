import { expect, test } from 'bun:test';
import { buildDecisionText } from './build-decision-text.ts';

test('it joins the title, decision, why and each rejected option, a line each', () => {
  const text = buildDecisionText({
    title: 'Water at dawn',
    decision: 'Water the beds before 7am.',
    why: 'The soil keeps the water.',
    rejected: [{ option: 'water at noon', why: 'it evaporates' }],
  });

  expect(text).toBe(
    'Water at dawn\nWater the beds before 7am.\nThe soil keeps the water.\nwater at noon: it evaporates',
  );
});
