// The daemon refused or dropped the connection. The code is the one the CLI library counts as an
// unreachable server.
export class DaemonUnreachableError extends Error {
  override readonly name = 'DaemonUnreachableError';

  readonly code = 'ECONNREFUSED';

  constructor(origin: string, options: ErrorOptions) {
    super(
      `The mindbutter daemon is not running at ${origin}. Start it with \`mindbutter serve\`.`,
      options,
    );
  }
}
