import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import type { ChatState } from '../state.js';

/**
 * Loads persistent Long-Term Memories for the current user from LangGraph's PostgresStore
 * before the LLM generates a response.
 */
export async function loadMemoryNode(
  _state: ChatState,
  config: LangGraphRunnableConfig
): Promise<Partial<ChatState>> {
  const userId = config.configurable?.user_id as string | undefined;
  const store = config.store;

  if (!userId || !store) {
    return { longTermMemories: [] };
  }

  try {
    const items = await store.search(['memories', userId], { limit: 25 });
    const longTermMemories = items
      .map((item) => item.value?.fact)
      .filter((fact): fact is string => typeof fact === 'string' && fact.trim().length > 0);

    return { longTermMemories };
  } catch (error) {
    console.error('loadMemoryNode failed:', error);
    return { longTermMemories: [] };
  }
}
