import { collectCallCosts } from './collect-call-costs.ts';
import { collectCarryCosts } from './collect-carry-costs.ts';
import { collectMessageHistory } from './collect-message-history.ts';
import { collectRuns } from './collect-runs.ts';
import { formatTable } from './format-table.ts';
import { parseReportArgs } from './parse-report-args.ts';
import { readSessionLogs } from './read-session-logs.ts';
import { readTranscript } from './read-transcript.ts';
import type { Run, SessionLog } from './types.ts';

const USAGE = 'usage: bun run report [--session <id> | --message <id>] [--human]';

interface Output {
  readonly exitCode: number;
  readonly text: string;
}

export async function runReport(args: readonly string[], stateDir: string): Promise<Output> {
  const parsed = parseReportArgs(args);

  if (parsed === null) {
    return { exitCode: 2, text: USAGE };
  }

  const logs = await readSessionLogs(stateDir);
  const report = await readView(parsed.view, logs);

  const text = parsed.isHuman ? formatReport(report) : JSON.stringify(report, null, 2);

  return { exitCode: 0, text };
}

type View = NonNullable<ReturnType<typeof parseReportArgs>>['view'];

async function readView(view: View, logs: readonly SessionLog[]) {
  const wanted = view.kind === 'session' ? logs.filter((log) => log.sessionID === view.id) : logs;
  const unreadable = wanted.flatMap((log) => log.unreadable);
  const sessions = wanted.map((log) => ({ sessionID: log.sessionID, runs: collectRuns(log) }));

  if (view.kind === 'session') {
    const compactions = sessions
      .flatMap((session) => session.runs)
      .map((run) => ({
        runID: run.runID,
        startedAt: run.startedAt,
        trigger: run.trigger,
        isUnfinished: run.result === null,
        transcriptPath: run.transcriptPath,
        result: run.result,
      }));

    return { compactions, unreadableCount: unreadable.length, unreadable };
  }

  const messageID = view.kind === 'message' ? view.id : null;

  const read = await Promise.all(
    sessions.map(async (session) => {
      const transcript = await readRunsTranscript(session.runs, messageID);

      return { sessionID: session.sessionID, runs: session.runs, transcript };
    }),
  );

  const transcriptsUnread = read
    .filter((session) => session.transcript === null)
    .map((session) => session.sessionID);

  if (view.kind === 'message') {
    const compactions = read.flatMap((session) =>
      collectMessageHistory(view.id, session.runs, session.transcript?.typedAtMs ?? null),
    );

    return { compactions, unreadableCount: unreadable.length, unreadable, transcriptsUnread };
  }

  const costs = read.flatMap((session) => {
    const calls = collectCallCosts(session.sessionID, session.runs);
    const requests = session.transcript?.requests ?? [];
    const carried = collectCarryCosts(session.sessionID, session.runs, requests);

    return [calls, carried].flat();
  });

  const unfinished = sessions
    .flatMap((session) => session.runs)
    .filter((run) => run.result === null)
    .map((run) => ({
      sessionID: run.sessionID,
      runID: run.runID,
      startedAt: run.startedAt,
      trigger: run.trigger,
    }));

  return {
    costs,

    // a row adds only its known costs here, and one that lacks any is counted beside it
    totalUsd: costs.reduce((total, row) => total + (row.usd ?? 0), 0),
    unpricedRows: costs.filter((row) => row.unpricedCalls > 0).length,
    unfinished,
    unreadableCount: unreadable.length,
    unreadable,
    transcriptsUnread,
  };
}

// The session's transcript, or null when no run names one that can be read. A session that wrote no
// run needs none.
async function readRunsTranscript(runs: readonly Run[], messageID: string | null) {
  if (runs.length === 0) {
    return { requests: [], typedAtMs: null };
  }

  const path = runs.findLast((run) => run.transcriptPath !== null)?.transcriptPath;

  if (path === undefined || path === null) {
    return null;
  }

  try {
    return await readTranscript(path, messageID);
  } catch {
    return null;
  }
}

// Each list of the report as a table under its name, and each other value on a line of its own.
function formatReport(report: object): string {
  return Object.entries(report)
    .map(([name, value]) => {
      if (!Array.isArray(value)) {
        return `${name}: ${String(value)}`;
      }

      const rows = value.map((row: unknown) =>
        typeof row === 'object' && row !== null ? row : { value: row },
      );

      return `${name}\n${formatTable(rows)}`;
    })
    .join('\n\n');
}
