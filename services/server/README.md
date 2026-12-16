**@mindbutter/server** is the mindbutter daemon: it serves the contract over RPC at `/rpc` and over
MCP at `/mcp` on 127.0.0.1, in front of the decisions module and its SQLite store. `startServer` is
its composition root.

```ts
import { parseServerConfig, startServer } from '@mindbutter/server';

const config = parseServerConfig(process.env);

if (config.kind === 'config') {
  const server = await startServer(config.config, {
    writeLog: (text) => process.stderr.write(text),
  });

  await server.stop();
}
```

The daemon listens on `$MINDBUTTER_PORT` (default 4917), and keeps its database at `$MINDBUTTER_DB`
or under `$XDG_DATA_HOME`. It refuses any request with an `Origin` header and any `Host` but
`127.0.0.1` or `localhost` on its port. The design is in
[Contract](../../docs/design/first-build/contract.md).
