import { expect, test } from 'bun:test';
import { pickRequestRefusal } from './pick-request-refusal.ts';

test.each([['127.0.0.1:4917'], ['localhost:4917'], ['LOCALHOST:4917']])(
  'it serves a request for the Host %s with no Origin',
  (host) => {
    expect(pickRequestRefusal({ host, origin: null }, 4917)).toBeNull();
  },
);

test.each([
  ['127.0.0.1:4918'],
  ['evil.example:4917'],
  ['127.0.0.1'],
  ['localhost.evil.example:4917'],
])('it refuses a request for the Host %s', (host) => {
  expect(pickRequestRefusal({ host, origin: null }, 4917)).toContain('Host');
});

test('it refuses a request with no Host', () => {
  expect(pickRequestRefusal({ host: null, origin: null }, 4917)).toContain('Host');
});

test('it refuses a request with an Origin, even from localhost', () => {
  const refusal = pickRequestRefusal(
    { host: '127.0.0.1:4917', origin: 'http://localhost:4917' },
    4917,
  );

  expect(refusal).toContain('Origin');
});

test.each([['127.0.0.1'], ['localhost'], ['127.0.0.1:80']])(
  'it serves a request for the Host %s when the daemon listens on port 80',
  (host) => {
    expect(pickRequestRefusal({ host, origin: null }, 80)).toBeNull();
  },
);
