import { expect, test } from 'bun:test';
import { collectStates } from './collect-states.ts';

test('it makes a decision that nothing replaces current', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'recorded' }, replaces: [] },
  ]);

  expect(states.get('dec_a')).toStrictEqual({ state: 'current', replacedBy: [] });
});

test('it makes a decision that a current decision replaces replaced', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'recorded' }, replaces: [] },
    { decisionID: 'dec_b', change: { kind: 'recorded' }, replaces: ['dec_a'] },
  ]);

  expect(states.get('dec_a')).toStrictEqual({ state: 'replaced', replacedBy: ['dec_b'] });
});

test('it makes a decision retracted when its latest change is a retraction', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'retracted', reason: 'not the owner' }, replaces: [] },
  ]);

  expect(states.get('dec_a')).toStrictEqual({ state: 'retracted', replacedBy: [] });
});

test('it ignores a replacement that is retracted', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'recorded' }, replaces: [] },
    {
      decisionID: 'dec_b',
      change: { kind: 'retracted', reason: 'not the owner' },
      replaces: ['dec_a'],
    },
  ]);

  expect(states.get('dec_a')).toStrictEqual({ state: 'current', replacedBy: [] });
});

test('it keeps a retracted decision retracted when another replaces it', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'retracted', reason: 'not the owner' }, replaces: [] },
    { decisionID: 'dec_b', change: { kind: 'recorded' }, replaces: ['dec_a'] },
  ]);

  expect(states.get('dec_a')).toStrictEqual({ state: 'retracted', replacedBy: ['dec_b'] });
});

test('it lists every replacer, sorted', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'recorded' }, replaces: [] },
    { decisionID: 'dec_c', change: { kind: 'recorded' }, replaces: ['dec_a'] },
    { decisionID: 'dec_b', change: { kind: 'recorded' }, replaces: ['dec_a'] },
  ]);

  expect(states.get('dec_a')?.replacedBy).toStrictEqual(['dec_b', 'dec_c']);
});

test('it lets a decision that is replaced still replace another', () => {
  const states = collectStates([
    { decisionID: 'dec_a', change: { kind: 'recorded' }, replaces: [] },
    { decisionID: 'dec_b', change: { kind: 'recorded' }, replaces: ['dec_a'] },
    { decisionID: 'dec_c', change: { kind: 'recorded' }, replaces: ['dec_b'] },
  ]);

  expect([
    states.get('dec_a')?.state,
    states.get('dec_b')?.state,
    states.get('dec_c')?.state,
  ]).toStrictEqual(['replaced', 'replaced', 'current']);
});
