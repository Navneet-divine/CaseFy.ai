import path from 'path';
import { fileURLToPath } from 'url';
import { MCPAdapter } from '@langchain/mcp-adapters';
import type { DynamicStructuredTool } from '@langchain/core/tools';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve both dev (.ts via tsx) and production (.js compiled in dist/)
const isCompiledJs = __filename.endsWith('.js');
const casefyServerPath = path.resolve(
  __dirname,
  isCompiledJs ? './servers/casefy.server.js' : './servers/casefy.server.ts'
);

/**
 * Shared LangGraph MCPAdapter connecting to CaseFy's root MCP server (`servers/casefy.server`).
 * External/remote MCP servers can also be added as extra keys here.
 */
export const mcpAdapter = new MCPAdapter({
  servers: {
    casefy: {
      transport: 'stdio',
      command: isCompiledJs ? 'node' : 'npx',
      args: isCompiledJs ? [casefyServerPath] : ['tsx', casefyServerPath],
      env: {
        TAVILY_API_KEY: process.env.TAVILY_API_KEY || '',
        CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID || '',
        CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN || '',
        CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
        CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || '',
        CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
      },
    },
  },
});

const toolsetCache = new Map<string, DynamicStructuredTool[]>();
let initPromise: Promise<Record<string, DynamicStructuredTool[]>> | null = null;

async function ensureToolsetsLoaded(): Promise<Record<string, DynamicStructuredTool[]>> {
  if (!initPromise) {
    initPromise = mcpAdapter
      .listToolsets()
      .then((toolsets) => {
        for (const [serverName, tools] of Object.entries(toolsets)) {
          toolsetCache.set(serverName, tools);
        }
        return toolsets;
      })
      .catch((err) => {
        initPromise = null;
        throw err;
      });
  }
  return initPromise;
}

/**
 * Returns all discovered MCP tools across all configured servers.
 */
export async function getAllMcpTools(): Promise<DynamicStructuredTool[]> {
  const toolsets = await ensureToolsetsLoaded();
  return Object.values(toolsets).flat();
}

/**
 * Returns specific MCP tools by tool name (matches exact name or suffix, e.g. "web_search").
 * Ideal for giving each specialized AI agent only its own tools.
 */
export async function getMcpToolsByNames(
  toolNames: string[]
): Promise<DynamicStructuredTool[]> {
  const allTools = await getAllMcpTools();
  return allTools.filter((tool) =>
    toolNames.some((name) => tool.name === name || tool.name.endsWith(`_${name}`))
  );
}
