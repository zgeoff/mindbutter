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
  readonly thinking?: boolean;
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

interface HTTPInit {
  readonly method?: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly timeoutMs?: number;
  readonly redirect?: 'follow' | 'manual';
}

export interface HTTPResponse {
  readonly status: number;
  readonly ok: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly text: string;
}

interface ProcessRunInit {
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
  readonly stdin?: string;
  readonly timeoutMs?: number;
}

export interface ProcessRunResult {
  readonly exitCode: number;
  readonly stdout: string;
  readonly stderr: string;
  readonly isStdoutTruncated: boolean;
  readonly isStderrTruncated: boolean;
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
  readonly http: { readonly fetch: (url: string, init?: HTTPInit) => Promise<HTTPResponse> };
  readonly process: {
    readonly run: (argv: readonly string[], init?: ProcessRunInit) => Promise<ProcessRunResult>;
  };
  readonly ui: {
    readonly log: (text: string, options?: LogOptions) => void;
    readonly resolve: (event: RenderInput) => Elements;
  };
}

// The values of the manifest's `userConfig` fields, as the host hands them to `register`.
export type ModOptions = Readonly<Record<string, boolean | number | string | readonly string[]>>;

// The events beneath the mod that its checks answer, each with what the host hands the handler.
interface StubbedEvents {
  readonly 'env.get': { readonly name: string };
  readonly 'fs.exists': { readonly path: string };
  readonly 'fs.read': { readonly path: string; readonly offset?: number; readonly length?: number };
  readonly 'fs.write': { readonly path: string; readonly text: string };
  readonly 'http.fetch': { readonly url: string; readonly init?: HTTPInit };
  readonly 'model.complete': CompleteRequest;
  readonly 'process.run': { readonly argv: readonly string[]; readonly init?: ProcessRunInit };
  readonly 'session.compact': CompactInput;
  readonly 'session.id': unknown;
  readonly 'session.info': unknown;
  readonly 'ui.log': { readonly text: string };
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

// One message as the list writes it.
export interface Entry {
  readonly id: string;
  readonly text: string;
}

export type ShortReplyLines = Readonly<Record<string, string | null>>;

export interface ChangeOfMind {
  readonly earlierIDs: readonly string[];
  readonly laterIDs: readonly string[];
}

// How likely each message is to matter later, from 0 to 1, by message ID.
export type Scores = Readonly<Record<string, number>>;

// What the decision model is shown of one message, in its own field names.
export interface DecisionState {
  readonly agent_message_before: string;
  readonly user_message: string;
  readonly what_the_reply_settled: string;
}

export interface ScoreRequest {
  readonly id: string;
  readonly state: DecisionState;

  // the texts the state was shortened from; the secret scan reads them, and they are never sent
  readonly sources: readonly string[];
}

// What the models that guide a cut list are given.
export interface CutContext {
  // null when no state folder could be found
  readonly sessionDir: string | null;
  readonly messages: readonly TypedMessage[];

  // the agent's rows of the transcript, unparsed
  readonly agentRows: readonly string[];
  readonly lines: ShortReplyLines;
  readonly isPrecompute: boolean;

  // prints the key of the decision model; empty turns the scores off
  readonly keyCommand: string;
}

export type FailureStep =
  | 'changes-model'
  | 'changes-read'
  | 'changes-write'
  | 'insert'
  | 'lines-model'
  | 'lines-read'
  | 'lines-write'
  | 'log-write'
  | 'scores-key'
  | 'scores-model'
  | 'scores-read'
  | 'scores-scan'
  | 'scores-write'
  | 'transcript';

export interface Failure {
  readonly step: FailureStep;

  // a known code or name, or 'unknown': never a string that could quote a message or a file
  readonly reason: string;
}

// What ranked a message when a list was cut: 'newest' is by age, for a message with no score too.
export type FillStep = 'change-of-mind' | 'newest' | 'scored';

export interface ReturnedMessage {
  readonly id: string;
  readonly step: FillStep;
}

export interface LeftOutMessage {
  readonly id: string;

  // 'limit' is only in a log of schema version 1
  readonly step: FillStep | 'insert' | 'limit' | 'precompute' | 'secret-scan';
}

export type CompletionJob = 'changes-of-mind' | 'short-reply-lines';

export interface CompletionCall {
  readonly job: CompletionJob;
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cacheReadTokens: number;
  readonly cacheWriteTokens: number;
  readonly durationMs: number;
  readonly isAnswered: boolean;
  readonly reason: string | null;
}

// Every request for a score in one compaction. The provider bills in dollars, with no token price.
export interface RelevanceCall {
  readonly job: 'relevance';
  readonly model: string;
  readonly requests: number;
  readonly failedRequests: number;

  // what the answers that gave a cost add up to
  readonly usd: number;

  // the answers that came without a cost
  readonly unpricedRequests: number;
  readonly durationMs: number;
  readonly isAnswered: boolean;
  readonly reason: string | null;
}

export type ModelCall = CompletionCall | RelevanceCall;

export interface CutDetails {
  readonly changesOfMind: number;
  readonly newest: number;
  readonly scored: number;
  readonly heldBackBySecretScan: number;
  readonly isSavedChangesUsed: boolean;
  readonly returnedBy: readonly ReturnedMessage[];
}

export interface StartRecord {
  readonly schemaVersion: 2;
  readonly type: 'start';
  readonly runID: string;
  readonly at: string;
  readonly trigger: CompactTrigger;
  readonly transcriptPath: string | null;
}

export interface ResultRecord {
  readonly schemaVersion: 2;
  readonly type: 'result';
  readonly runID: string;
  readonly at: string;
  readonly trigger: CompactTrigger;
  readonly outcome: 'compacted' | 'skipped';
  readonly list: 'cut' | 'whole';

  // null for a whole list
  readonly cut: CutDetails | null;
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
