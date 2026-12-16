import { expect, test } from 'bun:test';
import { buildMockVehicleRecordInput } from './build-mock-vehicle-record-input.ts';

test('it overrides a field of the record', () => {
  expect(buildMockVehicleRecordInput({ title: 'Boats' })).toMatchObject({
    title: 'Boats',
    decision: 'Staff park outside',
  });
});
