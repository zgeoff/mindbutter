#!/usr/bin/env bun
import { configureSync, defaultTextFormatter } from '@logtape/logtape';
import { runMindbutter } from './run-mindbutter.ts';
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

process.exitCode = await runMindbutter({
  argv: process.argv.slice(2),
  env: process.env,
  cwd: process.cwd(),
  io: {
    writeStdout: (text) => {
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
  startTimer,
});
