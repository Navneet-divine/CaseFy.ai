import { StateGraph, START, END } from '@langchain/langgraph';
import { ChatStateAnnotation } from './state.js';
import { loadMemoryNode } from './nodes/loadMemory.node.js';
import { chatNode } from './nodes/chat.node.js';
import { saveMemoryNode } from './nodes/saveMemory.node.js';
import { checkpointer } from './memory/checkpointer.js';
import { store } from './memory/store.js';

/**
 * LangGraph workflow with both Short-Term Memory (PostgresSaver)
 * and Long-Term Memory (PostgresStore):
 * START -> loadMemoryNode -> chatNode -> saveMemoryNode -> END
 */
const workflow = new StateGraph(ChatStateAnnotation)
  .addNode('loadMemoryNode', loadMemoryNode)
  .addNode('chatNode', chatNode)
  .addNode('saveMemoryNode', saveMemoryNode)
  .addEdge(START, 'loadMemoryNode')
  .addEdge('loadMemoryNode', 'chatNode')
  .addEdge('chatNode', 'saveMemoryNode')
  .addEdge('saveMemoryNode', END);

export const chatGraph = workflow.compile({ checkpointer, store });
