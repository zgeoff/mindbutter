import { expect, test } from 'bun:test';
import { contract } from '../contract.ts';
import { validateInput } from './validate-input.ts';

test('it returns the issues of an input the schema refuses', async () => {
  const result = await validateInput(contract.decisions.get, { decisionID: '' });

  expect(result).toHaveProperty('issues');
});

test('it returns the value of an input the schema accepts', async () => {
  const result = await validateInput(contract.decisions.get, { decisionID: 'dec_a' });

  expect(result).toStrictEqual({ value: { decisionID: 'dec_a' } });
});
