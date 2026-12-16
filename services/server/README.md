**@mindbutter/server** is the mindbutter daemon: it serves the contract over RPC at `/rpc` and over
MCP at `/mcp` on 127.0.0.1, in front of the decisions module, the push module and their SQLite
store. `startServer` is its composition root. It logs under the logger you pass, and never sets
where logs go: configure LogTape's sinks once, in the entry point. `parseServerConfig` returns
`{ kind: 'refused' }`, with a message naming the variable to fix, when `$MINDBUTTER_PORT` or
`$MINDBUTTER_DB` is invalid. The daemon loads the encoder once, from `$MINDBUTTER_MODEL_DIR` or the
model folder under `$XDG_DATA_HOME`. When the model files are missing or fail their checksum, it
logs why, starts with no encoder, and search ranks by keywords.

```ts
import { getLogger } from '@logtape/logtape';
import { parseServerConfig, startServer } from '@mindbutter/server';

const config = parseServerConfig(process.env);

if (config.kind === 'config') {
  const server = await startServer(config.config, { logger: getLogger(['mindbutter']) });

  await server.stop();
}
```

The daemon refuses a request that a web page could send. The design, with its port and refusals, is
in [Contract](../../docs/design/first-build/contract.md), and the push procedures are in
[Push](../../docs/design/first-build/push.md).
