// A mod loads without the claude-code package, and CI never has the host's generated typings, so
// this declares the parts of the host's API that the mod uses, copied from those typings.

export interface SessionMessage {
  readonly role: 'assistant' | 'user';
  readonly text: string;
  readonly toolUses: readonly unknown[];
  readonly handle?: string;
}

type CompactTrigger = 'auto' | 'manual' | 'plugin' | 'precompute';

export interface CompactInput {
  readonly trigger: CompactTrigger;
  readonly messages: readonly SessionMessage[];
  readonly agentId?: string;
  readonly instructions?: string;
}

export type CompactResult =
  | { readonly messages: readonly SessionMessage[]; readonly skip?: undefined }
  | { readonly skip: string; readonly messages?: undefined };

interface Usage {
  readonly input_tokens: number;
  readonly output_tokens: number;
  readonly cache_read_input_tokens: number;
  readonly cache_creation_input_tokens: number;
}

interface CompleteRequest {
  readonly model: string;
  readonly prompt: string;
  readonly maxTokens?: number;
  readonly timeoutMs?: number;
}

export interface CompleteResult {
  readonly isAnswered: boolean;
  readonly text?: string;
  readonly reason?: string;
  readonly model?: string;
  readonly usage: Usage;
}

interface ByteRange {
  readonly as: 'bytes';
  readonly offset: number;
  readonly length: number;
}

interface ModFs {
  readonly read: (path: string, options: ByteRange) => Promise<{ readonly base64: string }>;
  readonly write: (path: string, data: string) => Promise<void>;
  readonly exists: (path: string) => Promise<boolean>;
}

interface UserMessageProps {
  readonly text: string;
  readonly isExpanded: boolean;
}

interface RenderInput {
  readonly component: string;
  readonly surface: string;
  readonly props: UserMessageProps;
}

interface TextProps {
  readonly dimColor?: boolean;
  readonly children?: unknown;
}

interface Elements {
  readonly Text: (props: TextProps) => never;
}

interface LogOptions {
  readonly to?: 'debug' | 'transcript';
}

export interface ModAPI {
  readonly fs: ModFs;
  readonly env: { readonly get: (name: string) => Promise<string | undefined> };
  readonly session: {
    readonly id: () => Promise<string>;
    readonly info: () => Promise<{ readonly transcriptPath: string }>;
  };
  readonly model: { readonly complete: (request: CompleteRequest) => Promise<CompleteResult> };
  readonly ui: {
    readonly log: (text: string, options?: LogOptions) => void;
    readonly resolve: (event: RenderInput) => Elements;
  };
}

// The events beneath the mod that its checks answer, each with what the host hands the handler.
interface StubbedEvents {
  readonly 'env.get': { readonly name: string };
  readonly 'fs.exists': { readonly path: string };
  readonly 'fs.read': { readonly path: string; readonly offset?: number; readonly length?: number };
  readonly 'fs.write': { readonly path: string; readonly text: string };
  readonly 'model.complete': CompleteRequest;
  readonly 'session.compact': CompactInput;
  readonly 'session.id': unknown;
  readonly 'session.info': unknown;
  readonly 'ui.log': unknown;
}

export interface ModOn {
  (
    event: 'session.compact',
    hook: (
      $: ModAPI,
      event: CompactInput,
      next: (event: CompactInput) => Promise<CompactResult>,
    ) => Promise<CompactResult>,
  ): void;
  (
    event: 'ui.render',
    matcher: { readonly component: 'UserMessage' },
    hook: ($: ModAPI, event: RenderInput, next: (event: RenderInput) => unknown) => unknown,
  ): void;
  <Event extends keyof StubbedEvents>(
    event: Event,
    hook: ($: ModAPI, event: StubbedEvents[Event]) => unknown,
  ): void;
}

export interface TypedMessage {
  readonly id: string;
  readonly text: string;

  // how many of the transcript's agent rows come before this message
  readonly agentRowsBefore: number;
}

export type ShortReplyLines = Readonly<Record<string, string | null>>;

export type FailureStep =
  | 'insert'
  | 'lines-model'
  | 'lines-read'
  | 'lines-write'
  | 'log-write'
  | 'transcript';

export interface Failure {
  readonly step: FailureStep;

  // a known code or name, or 'unknown': never a string that could quote a message or a file
  readonly reason: string;
}

export interface LeftOutMessage {
  readonly id: string;
  readonly step: 'insert' | 'limit' | 'precompute';
}

export interface ModelCall {
  readonly job: 'short-reply-lines';
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly durationMs: number;
  readonly isAnswered: boolean;
  readonly reason: string | null;
}

interface StartRecord {
  readonly schemaVersion: 1;
  readonly type: 'start';
  readonly runID: string;
  readonly at: string;
  readonly trigger: CompactTrigger;
  readonly transcriptPath: string | null;
}

export interface ResultRecord {
  readonly schemaVersion: 1;
  readonly type: 'result';
  readonly runID: string;
  readonly at: string;
  readonly trigger: CompactTrigger;
  readonly outcome: 'compacted' | 'skipped';
  readonly list: 'cut' | 'whole';
  readonly typed: number;
  readonly returned: number;
  readonly returnedIDs: readonly string[];
  readonly leftOut: readonly LeftOutMessage[];
  readonly listCharacters: number;
  readonly modelCalls: readonly ModelCall[];
  readonly failures: readonly Failure[];
  readonly durationMs: number;
}

export type LogRecord = ResultRecord | StartRecord;

// What a check holds of the host's `$`, to raise the events the mod hooks.
interface MountTarget {
  readonly plugin: string;
  readonly surface: 'terminal';
  readonly component: 'UserMessage';
  readonly props: UserMessageProps;
}

interface MountedDrawing {
  readonly find: (query: ElementQuery) => Promise<MountedText | undefined>;
}

interface ElementQuery {
  readonly type: 'Text';
}

interface MountedText {
  readonly text: string;
}

export interface Engine {
  readonly session: { readonly compact: (input: CompactInput) => Promise<CompactResult> };
  readonly ui: { readonly mount: (target: MountTarget) => Promise<MountedDrawing> };
}
