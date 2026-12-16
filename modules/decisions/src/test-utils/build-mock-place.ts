import type { Place } from '../types.ts';

export function buildMockPlace(overrides: Partial<Place> = {}): Place {
  return {
    cwd: '/home/ada/src/kite',
    sessionID: '6c1e0b9a-2f4d-4c8e-9a51-3d7b2e8f1c40',
    ...overrides,
  };
}
