import type { RecordInput } from '../types.ts';
import { buildMockRecordInput } from './build-mock-record-input.ts';

// A record whose text is short, so the words of a query stay a large share of its vector.
export function buildMockVehicleRecordInput(overrides: Partial<RecordInput> = {}): RecordInput {
  return buildMockRecordInput({
    title: 'Vehicle policy',
    decision: 'Staff park outside',
    why: 'Safety',
    rejected: [],
    triggers: [],
    ...overrides,
  });
}
