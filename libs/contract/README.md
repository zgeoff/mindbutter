**@mindbutter/contract** defines the oRPC contract that the daemon serves and that the CLI and the
MCP tools are generated from. It holds the zod schemas, the typed errors and each tool's
description, and does no I/O.

```ts
import { contract } from '@mindbutter/contract';
import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';

const link = new RPCLink({ origin: 'http://127.0.0.1:4917', url: '/rpc' });
const client: ContractRouterClient<typeof contract> = createORPCClient(link);

await client.decisions.list({});
```

`bun run render` at the repo root writes the OpenAPI snapshot in `openapi.json`, and a test fails
when it is stale. The design is in [Contract](../../docs/design/first-build/contract.md).
