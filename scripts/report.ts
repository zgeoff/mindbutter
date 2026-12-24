import { resolveStateDir } from '../mods/mindbutter/hooks/resolve-state-dir.ts';
import { runReport } from './report/run-report.ts';

async function main() {
  const stateDir = resolveStateDir(process.env['XDG_STATE_HOME'], process.env['HOME']);

  if (stateDir === null) {
    throw new Error('set HOME or XDG_STATE_HOME to say where the logs are');
  }

  const output = await runReport(process.argv.slice(2), stateDir);

  process.stdout.write(`${output.text}\n`);

  process.exitCode = output.exitCode;
}

await main();
