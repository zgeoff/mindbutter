import type { mcp } from '@orpc/mcp';

// The @orpc/mcp entry also loads its MCP server registrar, measured at about 100 ms of every CLI
// start, a hook's 500 ms budget included. Its tool meta is plain data under this key.
const MCP_TOOL_KEY = '~mcp/tool';

type MCPTool = Parameters<typeof mcp.tool>[0];

// Builds the same meta plugin as the tool helper of @orpc/mcp, without loading that package.
export function buildMCPToolMeta(tool: MCPTool): ReturnType<typeof mcp.tool> {
  return {
    name: MCP_TOOL_KEY,
    init: (meta) => ({ ...meta, [MCP_TOOL_KEY]: tool }),
  };
}
