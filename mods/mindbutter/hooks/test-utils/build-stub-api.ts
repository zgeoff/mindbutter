import type { CompleteResult, HTTPResponse, ModAPI, ProcessRunResult } from '../types.ts';
import { buildCompletion } from './build-completion.ts';
import { buildFileAPI } from './build-file-api.ts';
import { buildProcessResult } from './build-process-result.ts';
import { buildScoreResponse } from './build-score-response.ts';

type Request<Call extends (...args: never[]) => unknown> = Parameters<Call>;

interface StubAPI {
  readonly $: ModAPI;
  readonly files: Map<string, Uint8Array>;

  // every call the mod made, in order
  readonly completions: Request<ModAPI['model']['complete']>[0][];
  readonly fetches: Request<ModAPI['http']['fetch']>[];
  readonly runs: Request<ModAPI['process']['run']>[];
  readonly logs: string[];

  // what answers each call; a test replaces one to make it fail
  readonly answers: {
    lines: () => CompleteResult;
    changes: () => CompleteResult;
    score: (body: string) => HTTPResponse;
    scan: (input: string) => ProcessRunResult;
    key: () => ProcessRunResult;
  };
}

// Stands for the whole host API: one session with its transcript at /transcript.jsonl and its state
// under /state. By default there are no changes of mind, each score is 0.5, and no text is flagged.
export function buildStubAPI(): StubAPI {
  const files = new Map<string, Uint8Array>();

  const completions: StubAPI['completions'] = [];
  const fetches: StubAPI['fetches'] = [];
  const runs: StubAPI['runs'] = [];
  const logs: string[] = [];

  const answers: StubAPI['answers'] = {
    lines: () => buildCompletion('{}'),
    changes: () => buildCompletion('[]'),
    score: () => buildScoreResponse(0.5),
    scan: () => buildProcessResult(0, '[]'),
    key: () => buildProcessResult(0, 'key-for-tests\n'),
  };

  const programs: Readonly<Record<string, (input: string) => ProcessRunResult>> = {
    gitleaks: (input) => answers.scan(input),
    sh: () => answers.key(),
    sleep: () => buildProcessResult(0, ''),
  };

  const variables: Readonly<Record<string, string>> = { XDG_STATE_HOME: '/state' };

  const $: ModAPI = {
    ...buildFileAPI(files),
    env: { get: (name) => Promise.resolve(variables[name]) },
    session: {
      id: () => Promise.resolve('session-1'),
      info: () => Promise.resolve({ transcriptPath: '/transcript.jsonl' }),
    },
    model: {
      complete: async (request) => {
        completions.push(request);

        await Promise.resolve();

        return request.model === 'opus' ? answers.changes() : answers.lines();
      },
    },
    http: {
      fetch: async (...request) => {
        fetches.push(request);

        await Promise.resolve();

        return answers.score(request[1]?.body ?? '');
      },
    },
    process: {
      run: async (...request) => {
        runs.push(request);

        await Promise.resolve();

        const program = programs[request[0][0] ?? ''];

        if (program === undefined) {
          throw new Error('no such program');
        }

        return program(request[1]?.stdin ?? '');
      },
    },
    ui: {
      log: (text) => {
        logs.push(text);
      },
      resolve: () => {
        throw new Error('nothing is drawn here');
      },
    },
  };

  return { $, files, completions, fetches, runs, logs, answers };
}
