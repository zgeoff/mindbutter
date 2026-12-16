import { runMindbutter } from '../run-mindbutter.ts';
import { startLocalIndex } from '../start-local-index.ts';
import { startTimer } from '../start-timer.ts';
import type { CLIDeps } from '../types.ts';

interface TestCLIRun {
  readonly argv: readonly string[];
  readonly port: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly cwd?: string;
  readonly stdin?: string;
  readonly waitForStopSignal?: () => Promise<void>;
  readonly readLocalIndex?: CLIDeps['readLocalIndex'];
  readonly startTimer?: CLIDeps['startTimer'];
  readonly appendHookLog?: CLIDeps['appendHookLog'];
}

// Runs one `mindbutter` command line against the daemon on `port`, as the entry point does, with
// the streams captured. It runs from a folder outside any repo, unless the run gives another.
export async function runTestCLI(run: TestCLIRun) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const hookLog: string[] = [];
  const env = { MINDBUTTER_PORT: String(run.port), ...run.env };

  const exitCode = await runMindbutter({
    argv: run.argv,
    env,
    cwd: run.cwd ?? '/tmp',
    io: {
      writeStdout: (text) => {
        stdout.push(text);
      },
      writeStderr: (text) => {
        stderr.push(text);
      },
      readTextFile: (path) => Bun.file(path).text(),
    },
    readStdin: () => Promise.resolve(run.stdin ?? ''),
    fetch: (url, init) => fetch(url, init),
    waitForStopSignal: run.waitForStopSignal ?? (() => Promise.resolve()),
    readLocalIndex: run.readLocalIndex ?? ((place) => startLocalIndex(env, place)),
    startTimer: run.startTimer ?? startTimer,
    appendHookLog:
      run.appendHookLog ??
      ((hook, reason) => {
        hookLog.push(`${hook}: ${reason}`);

        return Promise.resolve();
      }),
  });

  return {
    exitCode,
    stdout: stdout.join(''),
    stderr: stderr.join(''),
    hookLog,
    stdoutJSON: parseJSON(stdout.join('')),
    stderrJSON: parseJSON(stderr.join('')),
  };
}

// The JSON that the CLI printed, or undefined when it printed none.
function parseJSON(text: string): unknown {
  try {
    const value: unknown = JSON.parse(text);

    return value;
  } catch {
    return undefined;
  }
}
