import { writeFileSync } from 'node:fs';

// Preloaded into a process that a test starts. On exit, it writes the process's own clock as
// `ranMs`, and `lastResortExit`, true when a hook's last-resort exit made the `process.exit` call,
// read from that call's stack, to the JSON file at $MINDBUTTER_TEST_EXIT_FILE.
const exitFile = process.env['MINDBUTTER_TEST_EXIT_FILE'];

if (exitFile === undefined) {
  throw new Error('record-exit needs MINDBUTTER_TEST_EXIT_FILE');
}

const exitProcess = process.exit.bind(process);

// A stack frame that ends in the last-resort exit's own file, such as `(.../start-hook-exit.ts:12:5)`,
// so a folder named like that file never matches.
const lastResortFrame = /[\\/]start-hook-exit\.ts:\d+:\d+\)?$/mu;
let lastResortExit = false;

function exitAndRecordCaller(code?: number | string | null): never {
  lastResortExit = lastResortFrame.test(new Error('exit').stack ?? '');

  return exitProcess(code);
}

process.exit = exitAndRecordCaller;

process.on('exit', () => {
  writeFileSync(exitFile, JSON.stringify({ ranMs: performance.now(), lastResortExit }));
});
