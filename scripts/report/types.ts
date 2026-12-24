import type { LogRecord, ResultRecord } from '../../mods/mindbutter/hooks/types.ts';

export interface UnreadableRecord {
  readonly sessionID: string;

  // the line of the log, counted from 1; null when the whole file couldn't be read
  readonly line: number | null;
}

export interface SessionLog {
  readonly sessionID: string;
  readonly records: readonly LogRecord[];
  readonly unreadable: readonly UnreadableRecord[];
}

// One compaction: its start record, and its result when it wrote one.
export interface Run {
  readonly sessionID: string;
  readonly runID: string;
  readonly startedAt: string;
  readonly trigger: LogRecord['trigger'];
  readonly transcriptPath: string | null;
  readonly result: ResultRecord | null;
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
  readonly job: 'carried-list' | 'short-reply-lines';
  readonly calls: number;

  // null when the price table has no price for the model
  readonly usd: number | null;
}
