import type { CompactResult, CompleteResult, ModOn, SessionMessage } from '../types.ts';

export interface StubHost {
  // every file the mod can read, by path; a test changes the transcript by writing here
  readonly files: Map<string, string>;

  // the prompt of each model call, in order
  readonly prompts: string[];

  // the messages `next` was handed, one list per compaction
  readonly summarised: (readonly SessionMessage[])[];

  // what the test makes fail, or the model answer
  readonly fail: { reads: string | null; writes: string | null };
  model: (prompt: string) => CompleteResult;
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
    summarised: [],
    fail: { reads: null, writes: null },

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
    compaction: null,
  };

  on('session.id', () => ({ value: 'session-1' }));
  on('session.info', () => ({ value: { transcriptPath: STUB_TRANSCRIPT_PATH } }));
  on('env.get', (_api, event) => ({ value: event.name === 'HOME' ? '/home/sam' : undefined }));
  on('fs.exists', (_api, event) => ({ value: host.files.has(event.path) }));
  on('ui.log', () => ({ value: undefined }));

  on('fs.read', (_api, event) => {
    const content = host.files.get(event.path);

    if (
      content === undefined ||
      (host.fail.reads !== null && event.path.endsWith(host.fail.reads))
    ) {
      throw new Error('read refused');
    }

    const bytes = new TextEncoder()
      .encode(content)
      .subarray(event.offset, (event.offset ?? 0) + (event.length ?? 0));

    return { value: { base64: bytes.toBase64() } };
  });

  on('fs.write', (_api, event) => {
    if (host.fail.writes !== null && event.path.endsWith(host.fail.writes)) {
      throw new Error('write refused');
    }

    host.files.set(event.path, event.text);

    return { value: undefined };
  });

  on('model.complete', (_api, event) => {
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
