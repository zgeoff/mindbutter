import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createDecisions } from '@mindbutter/decisions';
import { createPush } from '@mindbutter/push';
import { createSQLiteStore } from '@mindbutter/store-sqlite';
import { createFileTranscript } from '@mindbutter/transcript-file';
import { createGitWorkspace } from '@mindbutter/workspace-git';
import { systemClock } from '@zgeoff/std';
import { buildIDSource } from './build-id-source.ts';
import { createApp } from './http/create-app.ts';
import { createRouter } from './router/create-router.ts';
import { startEncoder } from './start-encoder.ts';
import type { ServerConfig, ServerDeps, ServerHandle } from './types.ts';

const VERSION = '0.0.1';

// The daemon's composition root: it builds every adapter, creates and migrates the database, and
// listens at 127.0.0.1 on the config's port. It never sets log sinks; the entry point does. `stop()`
// refuses new calls, finishes those in flight, and closes the database.
export async function startServer(config: ServerConfig, deps: ServerDeps): Promise<ServerHandle> {
  const logger = deps.logger.getChild('server');

  await mkdir(dirname(config.dbPath), { recursive: true });

  const sqlite = await createSQLiteStore(config.dbPath, deps.logger.getChild('store'));

  const workspace = createGitWorkspace({
    logger: deps.logger.getChild('workspace'),
    clock: systemClock,
  });

  const encoder = await startEncoder(config.modelDir, deps.logger.getChild('encoder')).catch(
    async (error: unknown) => {
      await sqlite.close();

      throw error;
    },
  );

  const decisions = createDecisions({
    store: sqlite.store,
    workspace,
    clock: systemClock,
    newDecisionID: buildIDSource('dec_', fillRandomBytes),
    ...(encoder.semantic === undefined ? {} : { semantic: encoder.semantic }),
  });

  const push = createPush({
    store: sqlite.pushStore,
    transcript: createFileTranscript(),
    workspace,
    clock: systemClock,
    newCheckID: buildIDSource('chk_', fillRandomBytes),
  });

  let stopping = false;

  const inFlight = new Set<Promise<void>>();

  const app = createApp({
    router: createRouter(decisions, push),
    port: config.port,
    version: VERSION,
    isStopping: () => stopping,
    trackCall: () => {
      const call = Promise.withResolvers<void>();

      inFlight.add(call.promise);

      return () => {
        inFlight.delete(call.promise);
        call.resolve();
      };
    },
  });

  try {
    // Elysia sets reusePort by default, which lets a second daemon bind the same port and share the database.
    app.listen({ hostname: '127.0.0.1', port: config.port, reusePort: false });
  } catch (error) {
    await encoder.stop();
    await sqlite.close();

    throw error;
  }

  logger.info('mindbutter serve listens on 127.0.0.1:{port} with the database {dbPath}', {
    port: config.port,
    dbPath: config.dbPath,
  });

  const stopOnce = async (): Promise<void> => {
    stopping = true;

    await Promise.all(inFlight);

    // Not forced: a forced stop can cut off the reply of a call that has just finished.
    await app.stop();
    await encoder.stop();
    await sqlite.close();

    logger.info('mindbutter serve stopped');
  };

  let stopped: Promise<void> | null = null;

  return {
    port: config.port,
    stop: () => {
      stopped ??= stopOnce();

      return stopped;
    },
  };
}

function fillRandomBytes(bytes: Uint8Array): void {
  crypto.getRandomValues(bytes);
}
