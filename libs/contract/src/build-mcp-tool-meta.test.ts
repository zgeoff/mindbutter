import { expect, test } from 'bun:test';
import { oc } from '@orpc/contract';
import { getMcpToolMeta } from '@orpc/mcp';
import { buildMCPToolMeta } from './build-mcp-tool-meta.ts';

test('it attaches tool meta that @orpc/mcp reads back from the procedure', () => {
  const procedure = oc.meta(
    buildMCPToolMeta({
      name: 'mindbutter_plants_water',
      title: 'Water a plant',
      description: 'Waters one plant at its roots.',
      annotations: { idempotentHint: true },
    }),
  );

  expect(getMcpToolMeta(procedure)).toStrictEqual({
    name: 'mindbutter_plants_water',
    title: 'Water a plant',
    description: 'Waters one plant at its roots.',
    annotations: { idempotentHint: true },
  });
});
