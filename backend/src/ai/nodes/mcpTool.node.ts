import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { ToolNode } from '@langchain/langgraph/prebuilt';
import { getAllMcpTools } from '../mcp/index.js';
import type { ChatState } from '../state.js';

let cachedToolNode: ToolNode | null = null;

/**
 * Lazy-initializes LangGraph ToolNode with all discovered MCP tools
 * so server startup is never blocked.
 */
export async function mcpToolNode(
  state: ChatState,
  config: LangGraphRunnableConfig
) {
  if (!cachedToolNode) {
    const tools = await getAllMcpTools();
    cachedToolNode = new ToolNode(tools);
  }
  return cachedToolNode.invoke(state, config);
}
