import { writeFileSync } from 'node:fs';

// Preloaded into a process that a test starts. On exit, it writes the process's own clock, the ms
// since the process started, to the file at $MINDBUTTER_TEST_EXIT_FILE. A hook counts its time
// limit on that clock, so the reading leaves out the time the test spends starting the process.
const exitFile = process.env['MINDBUTTER_TEST_EXIT_FILE'];

if (exitFile === undefined) {
  throw new Error('record-exit-time needs MINDBUTTER_TEST_EXIT_FILE');
}

process.on('exit', () => {
  writeFileSync(exitFile, String(performance.now()));
});
