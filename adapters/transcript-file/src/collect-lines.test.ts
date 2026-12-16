import { expect, test } from 'bun:test';
import { collectLines } from './collect-lines.ts';
import { buildWindowPlan } from './test-utils/build-window-plan.ts';

test('it reads the complete lines and the byte range they end on', () => {
  const collected = collectLines(new TextEncoder().encode('{"a":1}\n{"b":2}\n'), buildWindowPlan());

  expect(collected).toStrictEqual({ lines: ['{"a":1}', '{"b":2}'], from: 100, to: 116 });
});

test('it leaves out a last line that has no line break yet, and stops before it', () => {
  const collected = collectLines(new TextEncoder().encode('{"a":1}\n{"b"'), buildWindowPlan());

  expect(collected).toStrictEqual({ lines: ['{"a":1}'], from: 100, to: 108 });
});

test('it stays at its start when no line is complete', () => {
  const collected = collectLines(new TextEncoder().encode('{"a"'), buildWindowPlan());

  expect(collected).toStrictEqual({ lines: [], from: 100, to: 100 });
});

test('it reads a last line with no line break when the range was fixed', () => {
  const collected = collectLines(
    new TextEncoder().encode('{"a":1}\n{"b":2}'),
    buildWindowPlan({ requiresNewlineEnd: false }),
  );

  expect(collected).toStrictEqual({ lines: ['{"a":1}', '{"b":2}'], from: 100, to: 115 });
});

test('it skips the cut start of a line when the window starts mid-line', () => {
  const plan = buildWindowPlan({ readFrom: 99, needsAlignment: true });
  const collected = collectLines(new TextEncoder().encode('rest of a line\n{"b":2}\n'), plan);

  expect(collected).toStrictEqual({ lines: ['{"b":2}'], from: 114, to: 122 });
});

test('it keeps the first line when the byte before the window is a line break', () => {
  const plan = buildWindowPlan({ readFrom: 99, needsAlignment: true });
  const collected = collectLines(new TextEncoder().encode('\n{"b":2}\n'), plan);

  expect(collected).toStrictEqual({ lines: ['{"b":2}'], from: 100, to: 108 });
});

test('it moves to the end of the window when one line fills it, so the cursor advances', () => {
  const plan = buildWindowPlan({ readFrom: 99, needsAlignment: true });
  const collected = collectLines(new TextEncoder().encode('the middle of a very long line'), plan);

  expect(collected).toStrictEqual({ lines: [], from: 120, to: 120 });
});

test('it moves to the end when the window ends on the line break of a line that began before it', () => {
  const plan = buildWindowPlan({ readFrom: 99, needsAlignment: true });
  const collected = collectLines(new TextEncoder().encode('the end of a very long line\n'), plan);

  expect(collected).toStrictEqual({ lines: [], from: 127, to: 127 });
});

test('it skips blank lines', () => {
  const collected = collectLines(
    new TextEncoder().encode('{"a":1}\n\n  \n{"b":2}\n'),
    buildWindowPlan(),
  );

  expect(collected.lines).toStrictEqual(['{"a":1}', '{"b":2}']);
});

test('it counts offsets in bytes, not characters', () => {
  const collected = collectLines(new TextEncoder().encode('{"a":"é"}\n'), buildWindowPlan());

  expect(collected.to).toBe(111);
});
