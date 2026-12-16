import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { configureSync, defaultTextFormatter, getLogger } from '@logtape/logtape';
import { createDecisions } from '@mindbutter/decisions';
import { createSQLiteStore } from '@mindbutter/store-sqlite';
import { createGitWorkspace } from '@mindbutter/workspace-git';
import { systemClock } from '@zgeoff/std';
import { buildDecisionIDSource } from './build-decision-id-source.ts';
import { createApp } from './http/create-app.ts';
import { createRouter } from './router/create-router.ts';
import type { ServerConfig, ServerDeps, ServerHandle } from './types.ts';

const VERSION = '0.0.1';

// The daemon's composition root: it builds every adapter, creates and migrates the database, and
// listens at 127.0.0.1 on the config's port. `stop()` refuses new calls, finishes those in flight,
// and closes the database.
export async function startServer(config: ServerConfig, deps: ServerDeps): Promise<ServerHandle> {
  configureSync({
    reset: true,
    sinks: {
      daemon: (record) => {
        deps.writeLog(defaultTextFormatter(record));
      },
    },
    loggers: [
      { category: ['mindbutter'], sinks: ['daemon'], lowestLevel: 'info' },
      { category: ['logtape', 'meta'], sinks: [], lowestLevel: 'warning' },
    ],
  });

  const logger = getLogger(['mindbutter', 'server']);

  await mkdir(dirname(config.dbPath), { recursive: true });

  const sqlite = await createSQLiteStore(config.dbPath, getLogger(['mindbutter', 'store']));

  const decisions = createDecisions({
    store: sqlite.store,
    workspace: createGitWorkspace({
      logger: getLogger(['mindbutter', 'workspace']),
      clock: systemClock,
    }),
    clock: systemClock,
    newDecisionID: buildDecisionIDSource((bytes) => {
      crypto.getRandomValues(bytes);
    }),
  });

  let stopping = false;

  const inFlight = new Set<Promise<void>>();

  const app = createApp({
    router: createRouter(decisions),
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
