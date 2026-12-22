import { expect, test } from 'bun:test';
import { getMcpToolMeta } from '@orpc/mcp';
import { contract } from './contract.ts';
import { buildMockRecordInput } from './test-utils/build-mock-record-input.ts';
import { validateInput } from './test-utils/validate-input.ts';

test('it accepts a whole record input', async () => {
  const input = buildMockRecordInput();

  const result = await validateInput(contract.decisions.record, input);

  expect(result).toStrictEqual({ value: input });
});

test('it gives a record that leaves out its triggers an empty list', async () => {
  const { triggers: _, ...input } = buildMockRecordInput();

  const result = await validateInput(contract.decisions.record, input);

  expect(result).toStrictEqual({ value: { ...input, triggers: [] } });
});

test('it adds no triggers to a correction that leaves them out', async () => {
  const input = {
    cwd: '/home/ada/src/kite',
    sessionID: 's1',
    agent: 'claude-code',
    decisionID: 'dec_a',
    latestVersion: 1,
    changes: { title: 'Release notes list each user-visible change' },
    reason: 'The owner reworded the title.',
  };

  const result = await validateInput(contract.decisions.correct, input);

  expect(result).toStrictEqual({ value: input });
});

test.each([
  ['an empty title', { title: '' }],
  ['a title of 101 characters', { title: 'x'.repeat(101) }],
  ['a title of two lines', { title: 'one\ntwo' }],
  ['a title split by a line separator', { title: 'one\u2028two' }],
  ['a trigger split by a paragraph separator', { triggers: ['one\u2029two'] }],
  ['an empty decision', { decision: '' }],
  ['an empty reason', { why: '' }],
  ['six triggers', { triggers: ['a', 'b', 'c', 'd', 'e', 'f'] }],
  ['a trigger of 61 characters', { triggers: ['x'.repeat(61)] }],
  ['an owner message of 201 characters', { ownerWords: 'x'.repeat(201) }],
  ['a decision ID twice in replaces', { replaces: ['dec_a', 'dec_a'] }],
  ['a relative cwd', { cwd: 'src/kite' }],
  ['an unknown rung', { holds: 'planet' }],
])('it rejects a record with %s', async (_name, change) => {
  const result = await validateInput(contract.decisions.record, buildMockRecordInput(change));

  expect(result).toHaveProperty('issues');
});

test.each([
  ['no change', {}],
  ['an empty title', { title: '' }],
  ['only an undefined field', { title: undefined }],
  ['a place with an empty session ID', { where: { repo: null, branch: null, sessionID: '' } }],
])('it rejects a correction with %s', async (_name, changes) => {
  const result = await validateInput(contract.decisions.correct, {
    cwd: '/home/ada/src/kite',
    sessionID: 's1',
    agent: 'claude-code',
    decisionID: 'dec_a',
    latestVersion: 1,
    changes,
    reason: 'A typo.',
  });

  expect(result).toHaveProperty('issues');
});

test('it rejects a list with a cwd and no session ID', async () => {
  const result = await validateInput(contract.decisions.list, { cwd: '/home/ada/src/kite' });

  expect(result).toHaveProperty('issues');
});

test('it accepts an unscoped list', async () => {
  const result = await validateInput(contract.decisions.list, { holds: 'repo' });

  expect(result).toStrictEqual({ value: { holds: 'repo' } });
});

test('it rejects a search limit of 51', async () => {
  const result = await validateInput(contract.decisions.search, {
    cwd: '/home/ada/src/kite',
    sessionID: 's1',
    query: 'release notes',
    limit: 51,
  });

  expect(result).toHaveProperty('issues');
});

test('it gives every procedure but attachSource a tool named after it', () => {
  const names = Object.entries(contract.decisions).map(([verb, procedure]) => [
    verb,
    getMcpToolMeta(procedure)?.name,
  ]);

  expect(names).toStrictEqual([
    ['record', 'mindbutter_decisions_record'],
    ['correct', 'mindbutter_decisions_correct'],
    ['retract', 'mindbutter_decisions_retract'],
    ['get', 'mindbutter_decisions_get'],
    ['list', 'mindbutter_decisions_list'],
    ['search', 'mindbutter_decisions_search'],
    ['index', 'mindbutter_decisions_index'],
    ['attachSource', undefined],
  ]);
});

test.each([['not-a-date'], ['2026-12-01'], ['2026-03-04T00:00:00.0001Z']])(
  'it rejects a list with a since of %s',
  async (since) => {
    const result = await validateInput(contract.decisions.list, { since });

    expect(result).toHaveProperty('issues');
  },
);

test.each([['2026-03-04T00:00:00Z'], ['2026-03-04T00:00:00.1Z'], ['2026-03-04T00:00:00.123Z']])(
  'it accepts a list with a since in UTC of %s',
  async (since) => {
    const result = await validateInput(contract.decisions.list, { since });

    expect(result).toStrictEqual({ value: { since } });
  },
);

test('it gives only pushes.list a tool, and names it mindbutter_pushes_list', () => {
  const names = Object.entries(contract.pushes).map(([verb, procedure]) => [
    verb,
    getMcpToolMeta(procedure)?.name,
  ]);

  expect(names).toStrictEqual([
    ['check', undefined],
    ['delivered', undefined],
    ['sessionStarted', undefined],
    ['list', 'mindbutter_pushes_list'],
  ]);
});

test('it accepts a whole push check input', async () => {
  const input = {
    sessionID: 's1',
    cwd: '/home/ada/src/kite',
    transcriptPath: '/home/ada/.claude/projects/kite/s1.jsonl',
    moment: 'prompt',
    prompt: 'add a changelog entry',
  };

  const result = await validateInput(contract.pushes.check, input);

  expect(result).toStrictEqual({ value: input });
});

test.each([
  ['an unknown moment', { moment: 'turn' }],
  ['a relative cwd', { cwd: 'src/kite' }],
  ['an empty transcript path', { transcriptPath: '' }],
])('it rejects a push check with %s', async (_name, change) => {
  const result = await validateInput(contract.pushes.check, {
    sessionID: 's1',
    cwd: '/home/ada/src/kite',
    transcriptPath: '/tmp/s1.jsonl',
    moment: 'tool',
    prompt: null,
    ...change,
  });

  expect(result).toHaveProperty('issues');
});

test.each([
  ['a limit of 0', { limit: 0 }],
  ['a limit of 501', { limit: 501 }],
  ['a since with a finer fraction', { since: '2026-03-04T00:00:00.0001Z' }],
])('it rejects a push list with %s', async (_name, input) => {
  const result = await validateInput(contract.pushes.list, input);

  expect(result).toHaveProperty('issues');
});

test('it accepts an unscoped push list', async () => {
  const result = await validateInput(contract.pushes.list, {});

  expect(result).toStrictEqual({ value: {} });
});
