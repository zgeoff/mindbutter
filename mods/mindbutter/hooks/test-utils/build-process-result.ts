import type { ProcessRunResult } from '../types.ts';

export function buildProcessResult(exitCode: number, stdout: string): ProcessRunResult {
  return { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false };
}
