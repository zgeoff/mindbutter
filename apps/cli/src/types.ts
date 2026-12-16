import type { Place } from '@mindbutter/decisions';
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

  // Builds the index text in this process from the database file, for a hook that finds the daemon
  // down. It reads the file and never creates or migrates it.
  readonly readLocalIndex: (place: Place) => Promise<string>;

  // Starts a cancellable timer for a deadline measured in milliseconds from CLI startup.
  readonly startTimer: (deadlineMs: number) => Timer;
}

export interface Timer {
  readonly elapsed: Promise<void>;
  readonly cancel: () => void;
}
