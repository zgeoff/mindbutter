import { expect, test } from 'bun:test';
import { contract } from '../contract.ts';
import { buildMockRecordInput } from './build-mock-record-input.ts';
import { validateInput } from './validate-input.ts';

test('it builds an input that the record schema accepts', async () => {
  const result = await validateInput(contract.decisions.record, buildMockRecordInput());

  expect(result).toHaveProperty('value');
});

test('it applies overrides on top of the defaults', () => {
  expect(buildMockRecordInput({ holds: 'session' })).toMatchObject({ holds: 'session' });
});
