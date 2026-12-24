// An ambient module can't import by a relative path, so the types come in through `import()`.
/* oxlint-disable typescript/consistent-type-imports */
// What this mod's checks use of `claude-code/testing`, each signature copied from the host's typings,
// which CI never has.
declare module 'claude-code/testing' {
  interface Matchers {
    readonly toBe: (expected: unknown) => void;
    readonly toStrictEqual: (expected: unknown) => void;
    readonly toContain: (item: unknown) => void;
    readonly toHaveLength: (length: number) => void;
  }

  export const expect: (actual: unknown) => Matchers & { readonly not: Matchers };

  interface TestOptions {
    readonly options: import('./types.ts').ModOptions;
  }

  export function test(
    name: string,
    options: TestOptions,
    body: (api: import('./types.ts').Engine, on: import('./types.ts').ModOn) => Promise<void>,
  ): void;
  export function test(
    name: string,
    body: (api: import('./types.ts').Engine, on: import('./types.ts').ModOn) => Promise<void>,
  ): void;
}
