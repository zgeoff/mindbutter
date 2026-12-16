import type { ErrorConstructors } from '../router/build-refusal-error.ts';

// Error constructors whose errors say their code and data, such as `NOT_FOUND {"decisionID":"a"}`.
export function buildMockErrorConstructors(): Required<ErrorConstructors> {
  return {
    NOT_FOUND: toError('NOT_FOUND'),
    STALE_VERSION: toError('STALE_VERSION'),
    RETRACTED: toError('RETRACTED'),
    ALREADY_RETRACTED: toError('ALREADY_RETRACTED'),
    NO_REPO: toError('NO_REPO'),
    NO_BRANCH: toError('NO_BRANCH'),
    REPLACES_CYCLE: toError('REPLACES_CYCLE'),
    REPLACES_WIDER: toError('REPLACES_WIDER'),
  };
}

interface AnyData {
  readonly data: unknown;
}

function toError(code: string): (options: AnyData) => Error {
  return (options) => new Error(`${code} ${JSON.stringify(options.data)}`);
}
