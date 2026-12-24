import type {
  CompactResult,
  CompleteResult,
  HTTPResponse,
  ModOn,
  ProcessRunResult,
  SessionMessage,
} from '../types.ts';
import { buildCompletion } from './build-completion.ts';
import { buildProcessResult } from './build-process-result.ts';
import { buildScoreResponse } from './build-score-response.ts';

export interface StubHost {
  // every file the mod can read, by path; a test changes the transcript by writing here
  readonly files: Map<string, string>;

  // the prompt of each model call for the lines on short replies, in order
  readonly prompts: string[];

  // the prompt of each model call for the changes of mind, in order
  readonly changesPrompts: string[];

  // the authorization and the body of each web request, in order
  readonly requests: { readonly authorization: string | undefined; readonly body: string }[];

  // the command of each program run, in order
  readonly runs: (readonly string[])[];

  // the lines written to the debug log
  readonly logged: string[];

  // the messages `next` was handed, one list per compaction
  readonly summarised: (readonly SessionMessage[])[];

  // what the test makes fail, or the model answer
  readonly fail: { writes: string | null };
  model: (prompt: string) => CompleteResult;
  changes: () => CompleteResult;
  score: () => HTTPResponse;
  run: (argv: readonly string[]) => ProcessRunResult;
  compaction: CompactResult | null;
}

export const STUB_TRANSCRIPT_PATH = '/work/transcript.jsonl';
export const STUB_SESSION_DIR = '/home/sam/.local/state/mindbutter/sessions/session-1';

// Stands for Claude Code beneath the mod. The host reads a handler that returns a promise as no
// answer, so each one is synchronous, and a thrown error reaches the mod as a failed call.
export function buildStubHost(on: ModOn): StubHost {
  const host: StubHost = {
    files: new Map(),
    prompts: [],
    changesPrompts: [],
    requests: [],
    runs: [],
    logged: [],
    summarised: [],
    fail: { writes: null },

    // by default every reply that was asked about settles nothing
    model: (prompt) => ({
      isAnswered: true,
      text: JSON.stringify(
        Object.fromEntries(
          [...prompt.matchAll(/<item id="(?<id>[^"]+)">/gu)].map((item) => [
            item.groups?.['id'],
            null,
          ]),
        ),
      ),
      model: 'claude-sonnet-5-6',
      usage: {
        input_tokens: 100,
        output_tokens: 20,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
    }),

    // by default no change of mind, one score for all, and a scan that flags nothing
    changes: () => buildCompletion('[]'),
    score: () => buildScoreResponse(0.5),
    run: (argv) => {
      const output = argv[0] === 'gitleaks' ? '[]' : 'key-for-tests';

      return buildProcessResult(0, output);
    },
    compaction: null,
  };

  on('session.id', () => ({ value: 'session-1' }));
  on('session.info', () => ({ value: { transcriptPath: STUB_TRANSCRIPT_PATH } }));
  on('env.get', (_api, event) => ({ value: event.name === 'HOME' ? '/home/sam' : undefined }));
  on('fs.exists', (_api, event) => ({ value: host.files.has(event.path) }));

  on('ui.log', (_api, event) => {
    host.logged.push(event.text);

    return { value: undefined };
  });

  on('http.fetch', (_api, event) => {
    host.requests.push({
      authorization: event.init?.headers?.['authorization'],
      body: event.init?.body ?? '',
    });

    return { value: host.score() };
  });

  on('process.run', (_api, event) => {
    host.runs.push(event.argv);

    return { value: host.run(event.argv) };
  });

  on('fs.read', (_api, event) => {
    const content = host.files.get(event.path);

    if (content === undefined) {
      throw new Error('read refused');
    }

    const bytes = new TextEncoder()
      .encode(content)
      .subarray(event.offset, (event.offset ?? 0) + (event.length ?? 0));

    return { value: { base64: bytes.toBase64() } };
  });

  on('fs.write', (_api, event) => {
    if (host.fail.writes !== null && event.path.includes(host.fail.writes)) {
      throw new Error('write refused');
    }

    host.files.set(event.path, event.text);

    return { value: undefined };
  });

  on('model.complete', (_api, event) => {
    if (event.model === 'opus') {
      host.changesPrompts.push(event.prompt);

      return { value: host.changes() };
    }

    host.prompts.push(event.prompt);

    return { value: host.model(event.prompt) };
  });

  on('session.compact', (_api, event) => {
    host.summarised.push(event.messages);

    return (
      host.compaction ?? {
        messages: [{ role: 'user', text: 'The summary.', toolUses: [] }],
      }
    );
  });

  return host;
}
