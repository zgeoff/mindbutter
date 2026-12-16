import { runMindbutter } from '../run-mindbutter.ts';

interface TestCLIRun {
  readonly argv: readonly string[];
  readonly port: number;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly cwd?: string;
  readonly stdin?: string;
  readonly waitForStopSignal?: () => Promise<void>;
}

// Runs one `mindbutter` command line against the daemon on `port`, as the entry point does, with
// the streams captured. It runs from a folder outside any repo, unless the run gives another.
export async function runTestCLI(run: TestCLIRun) {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const logs: string[] = [];

  const exitCode = await runMindbutter({
    argv: run.argv,
    env: { MINDBUTTER_PORT: String(run.port), ...run.env },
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
    writeLog: (text) => {
      logs.push(text);
    },
  });

  return {
    exitCode,
    stdout: stdout.join(''),
    stderr: stderr.join(''),
    stdoutJSON: parseJSON(stdout.join('')),
    stderrJSON: parseJSON(stderr.join('')),
    logs,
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
