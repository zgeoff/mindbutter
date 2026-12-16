import { join } from 'node:path';
import type { Encoder } from '@mindbutter/decisions';
import { collectTextChunks } from './collect-text-chunks.ts';
import { MODEL_FILES } from './files/model-files.ts';
import type { ModelFile } from './files/model-files.ts';
import { readModelFileState } from './files/read-model-file-state.ts';

export interface ONNXEncoder extends Encoder {
  readonly stop: () => Promise<void>;
}

export type EncoderStart =
  | { readonly kind: 'started'; readonly encoder: ONNXEncoder }
  | { readonly kind: 'unavailable'; readonly reason: string };

// Checks each model file against its pinned checksum, then loads the model. A file that is missing
// or has another checksum gives `unavailable` with the reason and the command that fetches it.
export async function startONNXEncoder(
  modelDir: string,
  files: readonly ModelFile[] = MODEL_FILES,
): Promise<EncoderStart> {
  const problems = await readFileProblems(modelDir, files);

  if (problems.length > 0) {
    return {
      kind: 'unavailable',
      reason: `${problems.join('; ')}. Run \`bun run models\` to fetch the model files.`,
    };
  }

  try {
    return { kind: 'started', encoder: await loadEncoder(modelDir) };
  } catch (error) {
    return {
      kind: 'unavailable',
      reason: `The model in ${modelDir} did not load: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

async function readFileProblems(modelDir: string, files: readonly ModelFile[]): Promise<string[]> {
  const states = await Promise.all(
    files.map(async (file) => ({ file, state: await readModelFileState(modelDir, file) })),
  );

  return states.flatMap((entry) => {
    const path = join(modelDir, entry.file.path);

    if (entry.state === 'missing') {
      return [`${path} is missing`];
    }

    return entry.state === 'wrong-checksum' ? [`${path} does not have the pinned SHA-256`] : [];
  });
}

// The model reads at most 512 tokens, its 2 special tokens included.
const WINDOW_TOKENS = 510;
const CHUNK_TOKENS = 100;

// The model card asks for this prefix on a query and for none on a stored text.
const QUERY_PREFIX = 'Represent this sentence for searching relevant passages: ';

async function loadEncoder(modelDir: string): Promise<ONNXEncoder> {
  // A dynamic import loads the native runtime only in a process that runs the encoder.
  const [ort, { Tokenizer }] = await Promise.all([
    import('onnxruntime-node'),
    import('@huggingface/tokenizers'),
  ]);

  const [tokenizerJSON, tokenizerConfig] = await Promise.all([
    readJSONObject(join(modelDir, 'tokenizer.json')),
    readJSONObject(join(modelDir, 'tokenizer_config.json')),
  ]);

  const tokenizer = new Tokenizer(tokenizerJSON, tokenizerConfig);

  const countTokens = (text: string) =>
    tokenizer.encode(text, { add_special_tokens: false }).ids.length;

  // The session loads by path, so the runtime finds the .onnx_data weights beside the graph.
  const session = await ort.InferenceSession.create(join(modelDir, 'onnx/model_quantized.onnx'), {
    executionProviders: ['cpu'],
    interOpNumThreads: 1,
  });

  // The int8 graph quantizes each run by its largest values, so a text batched with others encodes
  // differently from the same text alone. One text a run keeps each vector free of its neighbours.
  const encodeText = async (text: string): Promise<Float32Array> => {
    const ids = buildModelIDs(tokenizer.encode(text).ids);
    const shape = [1, ids.length];

    const outputs = await session.run({
      input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), shape),
      attention_mask: new ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), shape),
      token_type_ids: new ort.Tensor('int64', new BigInt64Array(ids.length), shape),
    });

    const pooled = outputs['sentence_embedding'];

    if (pooled === undefined) {
      throw new Error('the encoder model has no sentence_embedding output');
    }

    if (!(pooled.data instanceof Float32Array)) {
      throw new TypeError(
        `the encoder model's sentence_embedding output is ${pooled.type}, not float32`,
      );
    }

    return normalizeVector(pooled.data);
  };

  return {
    encode: async (texts, as) => {
      const vectors: Float32Array[] = [];

      for (const text of texts) {
        const input = as === 'query' ? `${QUERY_PREFIX}${text}` : text;

        const vector = await encodeText(input);

        vectors.push(vector);
      }

      return vectors;
    },
    splitText: (text) =>
      countTokens(text) <= WINDOW_TOKENS
        ? [text]
        : collectTextChunks(text, countTokens, CHUNK_TOKENS),
    stop: () => session.release(),
  };
}

async function readJSONObject(path: string): Promise<object> {
  const value: unknown = await Bun.file(path).json();

  if (typeof value !== 'object' || value === null) {
    throw new Error(`${path} holds no JSON object`);
  }

  return value;
}

const MAX_TOKENS = 512;

function buildModelIDs(ids: readonly number[]): readonly number[] {
  const last = ids.at(-1);

  return ids.length <= MAX_TOKENS || last === undefined
    ? ids
    : [...ids.slice(0, MAX_TOKENS - 1), last];
}

function normalizeVector(vector: Float32Array): Float32Array {
  const norm = Math.hypot(...vector);

  return norm === 0 ? vector : vector.map((value) => value / norm);
}
