import type { WindowPlan } from '../pick-window.ts';

// A plan that reads from byte 100 to byte 120 and needs a complete last line.
export function buildWindowPlan(overrides: Partial<WindowPlan> = {}): WindowPlan {
  return { readFrom: 100, end: 120, needsAlignment: false, requiresNewlineEnd: true, ...overrides };
}
