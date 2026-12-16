import { expect, test } from 'bun:test';
import { buildMockErrorConstructors } from '../test-utils/build-mock-error-constructors.ts';
import { buildRefusalError } from './build-refusal-error.ts';

test.each([
  [{ kind: 'not-found', decisionID: 'dec_a' }, 'NOT_FOUND {"decisionID":"dec_a"}'],
  [{ kind: 'already-retracted', decisionID: 'dec_a' }, 'ALREADY_RETRACTED {"decisionID":"dec_a"}'],
  [{ kind: 'needs-restore', decisionID: 'dec_a' }, 'RETRACTED {"decisionID":"dec_a"}'],
  [
    { kind: 'stale-version', decisionID: 'dec_a', current: 3 },
    'STALE_VERSION {"decisionID":"dec_a","current":3}',
  ],
  [{ kind: 'replaces-wider', decisionID: 'dec_b' }, 'REPLACES_WIDER {"decisionID":"dec_b"}'],
  [
    { kind: 'replaces-cycle', decisionIDs: ['dec_a', 'dec_b'] },
    'REPLACES_CYCLE {"decisionIDs":["dec_a","dec_b"]}',
  ],
  [{ kind: 'no-repo', cwd: '/tmp/x' }, 'NO_REPO {"cwd":"/tmp/x"}'],
  [{ kind: 'no-branch', cwd: '/tmp/x' }, 'NO_BRANCH {"cwd":"/tmp/x"}'],
] as const)('it maps the refusal %o to its typed error', (refusal, message) => {
  expect(buildRefusalError(refusal, buildMockErrorConstructors()).message).toBe(message);
});

test('it throws when the procedure declares no error for the refusal', () => {
  expect(() => buildRefusalError({ kind: 'no-repo', cwd: '/tmp/x' }, {})).toThrow();
});
