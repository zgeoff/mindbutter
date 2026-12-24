import type { ModelCall, ResultRecord, StartRecord } from '../../mods/mindbutter/hooks/types.ts';

// The log of a session can start with records of schema version 1, which say nothing of how a list
// was cut.
type FirstResultRecord = Omit<ResultRecord, 'cut' | 'schemaVersion'> & {
  readonly schemaVersion: 1;
};

type LoggedStart = Omit<StartRecord, 'schemaVersion'> & { readonly schemaVersion: 1 | 2 };

export type LoggedResult = FirstResultRecord | ResultRecord;

export type LoggedRecord = LoggedResult | LoggedStart;

export interface UnreadableRecord {
  readonly sessionID: string;

  // the file of the record; null when the session's log folder couldn't be read
  readonly file: string | null;
}

export interface SessionLog {
  readonly sessionID: string;
  readonly records: readonly LoggedRecord[];
  readonly unreadable: readonly UnreadableRecord[];
}

// One compaction: its start record, and its result when it wrote one.
export interface Run {
  readonly sessionID: string;
  readonly runID: string;
  readonly startedAt: string;
  readonly trigger: LoggedRecord['trigger'];
  readonly transcriptPath: string | null;
  readonly result: LoggedResult | null;
}

// One model request of a session, as its transcript holds it.
export interface ModelRequest {
  readonly model: string;
  readonly atMs: number;
  readonly promptTokens: number;
}

export interface Tokens {
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
}

export interface CostRow extends Tokens {
  readonly sessionID: string;
  readonly model: string;
  readonly job: ModelCall['job'] | 'carried-list';
  readonly calls: number;

  // what the calls with a known cost add up to; null when the price table has no price for the model
  readonly usd: number | null;

  // the calls whose cost isn't known
  readonly unpricedCalls: number;
}
