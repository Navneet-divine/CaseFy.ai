import { SystemMessage } from '@langchain/core/messages';
import { llm } from '../llm.js';
import { CASEFY_SYSTEM_PROMPT } from '../../utils/ai.js';
import type { ChatState } from '../state.js';

/**
 * Primary chat node: injects Long-Term Memories into the SystemMessage,
 * passes Short-Term thread messages (`state.messages`) to ChatGroq,
 * and returns the model's AIMessage to be appended to state.
 */
export async function chatNode(state: ChatState) {
  let systemPrompt = CASEFY_SYSTEM_PROMPT;

  if (state.longTermMemories && state.longTermMemories.length > 0) {
    const memoryBullets = state.longTermMemories.map((fact) => `- ${fact}`).join('\n');
    systemPrompt += `\n\n[LONG-TERM USER MEMORY]\nUse these known facts and preferences about the user across conversations:\n${memoryBullets}`;
  }

  const response = await llm.invoke([
    new SystemMessage(systemPrompt),
    ...state.messages,
  ]);

  return { messages: [response] };
}
