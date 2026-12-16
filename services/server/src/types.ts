import type { Logger } from '@logtape/logtape';

export interface ServerConfig {
  // The port to listen on, at 127.0.0.1.
  readonly port: number;

  // The path of the database file, which the daemon creates and migrates when it starts.
  readonly dbPath: string;

  // The folder of the model files, which the daemon loads at start for search by meaning. Null
  // names no folder, and search ranks by keywords.
  readonly modelDir: string | null;
}

export interface ServerDeps {
  // The logger the daemon logs under, with a child for each part. The entry point sets its sinks.
  readonly logger: Logger;
}

export interface ServerHandle {
  // The port the daemon listens on.
  readonly port: number;

  // Refuses new calls, finishes those in flight, and closes the database.
  readonly stop: () => Promise<void>;
}

export type ConfigResult =
  | { readonly kind: 'config'; readonly config: ServerConfig }
  | { readonly kind: 'refused'; readonly message: string };
