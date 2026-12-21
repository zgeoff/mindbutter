import { writeFileSync } from 'node:fs';

// Preloaded into a process that a test starts. On exit, it writes the process's own clock as
// `ranMs`, and `lastResortExit`, true when a hook's last-resort exit made the `process.exit` call,
// read from that call's stack, to the JSON file at $MINDBUTTER_TEST_EXIT_FILE.
const exitFile = process.env['MINDBUTTER_TEST_EXIT_FILE'];

if (exitFile === undefined) {
  throw new Error('record-exit needs MINDBUTTER_TEST_EXIT_FILE');
}

const exitProcess = process.exit.bind(process);
let lastResortExit = false;

function exitAndRecordCaller(code?: number | string | null): never {
  lastResortExit = new Error('exit').stack?.includes('start-hook-exit.ts') ?? false;

  return exitProcess(code);
}

process.exit = exitAndRecordCaller;

process.on('exit', () => {
  writeFileSync(exitFile, JSON.stringify({ ranMs: performance.now(), lastResortExit }));
});
