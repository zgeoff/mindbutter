import { expect, test } from 'bun:test';
import { buildMockErrorConstructors } from './build-mock-error-constructors.ts';

test('it builds errors that say their code and data', () => {
  const constructors = buildMockErrorConstructors();
  const noRepo = constructors.NO_REPO;
  const error = noRepo({ data: { cwd: '/tmp' } });

  expect(error.message).toBe('NO_REPO {"cwd":"/tmp"}');
});
