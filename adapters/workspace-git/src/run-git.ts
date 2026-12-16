import type { Logger } from '@logtape/logtape';
import type { Clock } from '@zgeoff/std';

export interface GitDeps {
  readonly logger: Logger;
  readonly clock: Pick<Clock, 'now'>;
}

export interface GitResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
}

const SLOW_GIT_MS = 1000;

// Runs git in `cwd`, and logs a call slower than 1 second. It logs and throws only when git can't
// start.
export async function runGit(
  deps: GitDeps,
  cwd: string,
  args: readonly string[],
): Promise<GitResult> {
  const startedAtMs = deps.clock.now();

  const [stdout, stderr, exitCode] = await spawnGit(cwd, args).catch((error: unknown) => {
    deps.logger.warn('git {args} in {cwd} could not start: {error}', { args, cwd, error });
    throw error;
  });

  const durationMs = deps.clock.now() - startedAtMs;

  if (durationMs > SLOW_GIT_MS) {
    deps.logger.warn('git {args} in {cwd} took {durationMs} ms.', { args, cwd, durationMs });
  }

  return { exitCode, stdout: stdout.trim(), stderr: stderr.trim() };
}

// Async, so a throw from Bun.spawn, such as for a missing folder, arrives as a rejection.
async function spawnGit(cwd: string, args: readonly string[]): Promise<[string, string, number]> {
  const process = Bun.spawn(['git', ...args], {
    cwd,
    stdout: 'pipe',
    stderr: 'pipe',
    stdin: 'ignore',
  });

  const result = await Promise.all([
    new Response(process.stdout).text(),
    new Response(process.stderr).text(),
    process.exited,
  ]);

  return result;
}
