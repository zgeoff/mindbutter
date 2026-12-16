export interface ServerConfig {
  // The port to listen on, at 127.0.0.1.
  readonly port: number;

  // The path of the database file, which the daemon creates and migrates when it starts.
  readonly dbPath: string;
}

export interface ServerDeps {
  // Writes one formatted log line to the daemon's log.
  readonly writeLog: (text: string) => void;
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
