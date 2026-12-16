#!/usr/bin/env bun
import { runMindbutter } from './run-mindbutter.ts';

// The entry point owns `process`: it hands the environment, the streams and the stop signal to the
// CLI, and sets the exit code.
const stopSignal = Promise.withResolvers<void>();

process.once('SIGTERM', () => {
  stopSignal.resolve();
});

process.once('SIGINT', () => {
  stopSignal.resolve();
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
  waitForStopSignal: () => stopSignal.promise,
  writeLog: (text) => {
    process.stderr.write(text);
  },
});
