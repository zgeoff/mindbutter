import type { CLIIO } from '@zgeoff/orpc-cli';

export interface CLIDeps {
  // The command line after the program name.
  readonly argv: readonly string[];

  // The environment the CLI reads, which holds MINDBUTTER_PORT and CLAUDE_CODE_SESSION_ID.
  readonly env: Readonly<Record<string, string | undefined>>;

  // The folder the CLI runs in.
  readonly cwd: string;

  readonly io: CLIIO;

  // Reads all of stdin as text.
  readonly readStdin: () => Promise<string>;

  // Calls the daemon over HTTP.
  readonly fetch: (url: string, init: RequestInit) => Promise<Response>;

  // Resolves when the process is asked to stop, such as by SIGTERM.
  readonly waitForStopSignal: () => Promise<void>;

  // Writes one formatted log line of the daemon to stderr.
  readonly writeLog: (text: string) => void;
}
