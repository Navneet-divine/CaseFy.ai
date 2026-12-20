import { StateGraph, START, END } from '@langchain/langgraph';
import { isAIMessage } from '@langchain/core/messages';
import { ChatStateAnnotation, type ChatState } from './state.js';
import { loadMemoryNode } from './nodes/loadMemory.node.js';
import { chatNode } from './nodes/chat.node.js';
import { mcpToolNode } from './nodes/mcpTool.node.js';
import { saveMemoryNode } from './nodes/saveMemory.node.js';
import { checkpointer } from './memory/checkpointer.js';
import { store } from './memory/store.js';

/**
 * Routes to `mcpToolNode` if the LLM requested tool calls, otherwise proceeds to `saveMemoryNode`.
 */
function routeAfterChat(state: ChatState) {
  const lastMsg = state.messages[state.messages.length - 1];
  if (isAIMessage(lastMsg) && lastMsg.tool_calls && lastMsg.tool_calls.length > 0) {
    return 'tools';
  }
  return 'save';
}

/**
 * LangGraph ReAct workflow with Short-Term Memory (PostgresSaver),
 * Long-Term Memory (PostgresStore), and MCP Tools (ToolNode):
 * START -> loadMemoryNode -> chatNode <-> mcpToolNode -> saveMemoryNode -> END
 */
const workflow = new StateGraph(ChatStateAnnotation)
  .addNode('loadMemoryNode', loadMemoryNode)
  .addNode('chatNode', chatNode)
  .addNode('mcpToolNode', mcpToolNode)
  .addNode('saveMemoryNode', saveMemoryNode)
  .addEdge(START, 'loadMemoryNode')
  .addEdge('loadMemoryNode', 'chatNode')
  .addConditionalEdges('chatNode', routeAfterChat, {
    tools: 'mcpToolNode',
    save: 'saveMemoryNode',
  })
  .addEdge('mcpToolNode', 'chatNode')
  .addEdge('saveMemoryNode', END);

export const chatGraph = workflow.compile({ checkpointer, store });
