import type { Logger } from '@logtape/logtape';
import type { SemanticSearch } from '@mindbutter/decisions';
import { startONNXEncoder } from '@mindbutter/encoder-onnx';

export interface StartedEncoder {
  // Absent when the daemon has no encoder, so search ranks by keywords.
  readonly semantic: SemanticSearch | undefined;
  readonly stop: () => Promise<void>;
}

// Loads the encoder once, for the daemon. Model files that are missing or fail their checksum leave
// the daemon with no encoder: it logs why and goes on.
export async function startEncoder(
  modelDir: string | null,
  logger: Logger,
): Promise<StartedEncoder> {
  if (modelDir === null) {
    logger.warn('No model folder is set, so search ranks by keywords only.');

    return { semantic: undefined, stop: () => Promise.resolve() };
  }

  const startedAtMs = performance.now();

  const started = await startONNXEncoder(modelDir);

  if (started.kind === 'unavailable') {
    logger.warn('The encoder did not start, so search ranks by keywords only: {reason}', {
      reason: started.reason,
    });

    return { semantic: undefined, stop: () => Promise.resolve() };
  }

  logger.info('The encoder loaded from {modelDir} in {durationMs} ms.', {
    modelDir,
    durationMs: Math.round(performance.now() - startedAtMs),
  });

  return {
    semantic: {
      encoder: started.encoder,
      onError: (error) => {
        logger.error('The encoder failed: {error}', { error });
      },
    },
    stop: () => started.encoder.stop(),
  };
}
