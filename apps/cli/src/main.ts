#!/usr/bin/env bun
import { configureSync, defaultTextFormatter } from '@logtape/logtape';
import { runMindbutter } from './run-mindbutter.ts';
import { startHookLog } from './start-hook-log.ts';
import { startLocalIndex } from './start-local-index.ts';
import { startTimer } from './start-timer.ts';

// The entry point owns `process`: it sends the logs to stderr, hands the environment, the streams
// and the stop signal to the CLI, and sets the exit code. It listens for SIGTERM and SIGINT only once a command waits for them,
// so every other command still ends on the signal's default.
function waitForStopSignal(): Promise<void> {
  const signal = Promise.withResolvers<void>();

  process.once('SIGTERM', signal.resolve);
  process.once('SIGINT', signal.resolve);

  return signal.promise;
}

configureSync({
  sinks: {
    stderr: (record) => {
      process.stderr.write(defaultTextFormatter(record));
    },
  },
  loggers: [
    { category: ['mindbutter'], sinks: ['stderr'], lowestLevel: 'info' },
    { category: ['logtape', 'meta'], sinks: [], lowestLevel: 'warning' },
  ],
});

const argv = process.argv.slice(2);

// Every hook prints its answer and exits within a second of the process's start, whatever stalls,
// such as a daemon call after the output or a hook log on a slow disk. This leaves the rest of the
// second to Bun's exit. A hook that printed nothing by then prints `{}`.
const HOOK_EXIT_MS = 900;
let wroteStdout = false;

if (argv[0] === 'hook') {
  setTimeout(
    () => {
      if (!wroteStdout) {
        process.stdout.write('{}\n');
      }

      process.exit(0);
    },
    Math.max(0, HOOK_EXIT_MS - performance.now()),
  ).unref();
}

const exitCode = await runMindbutter({
  argv,
  env: process.env,
  cwd: process.cwd(),
  io: {
    writeStdout: (text) => {
      wroteStdout = true;

      process.stdout.write(text);
    },
    writeStderr: (text) => {
      process.stderr.write(text);
    },
    readTextFile: (path) => Bun.file(path).text(),
  },
  readStdin: () => Bun.stdin.text(),
  fetch: (url, init) => fetch(url, init),
  waitForStopSignal,
  readLocalIndex: (place) => startLocalIndex(process.env, place),
  startTimer: (deadlineMs) => startTimer(Math.max(0, deadlineMs - performance.now())),
  appendHookLog: startHookLog(process.env),
});

process.exitCode = exitCode;

// A hook has a time limit, and work that lost its race, such as a call to a slow daemon, must not
// hold the process past it. It ends once its output is written.
if (argv[0] === 'hook') {
  await new Promise<void>((resolve) => {
    process.stdout.write('', () => {
      resolve();
    });
  });

  process.exit(exitCode);
}
