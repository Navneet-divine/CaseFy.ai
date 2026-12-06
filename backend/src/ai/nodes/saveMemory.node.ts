import crypto from 'crypto';
import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { isHumanMessage } from '@langchain/core/messages';
import { extractorLlm } from '../llm.js';
import type { ChatState } from '../state.js';

/**
 * Extracts durable user facts/preferences from the latest user message
 * and persists them into LangGraph's PostgresStore under `["memories", userId]`.
 */
export async function saveMemoryNode(
  state: ChatState,
  config: LangGraphRunnableConfig
): Promise<Partial<ChatState>> {
  const userId = config.configurable?.user_id as string | undefined;
  const store = config.store;

  if (!userId || !store) {
    return {};
  }

  const latestHumanMsg = [...state.messages].reverse().find((m) => isHumanMessage(m));
  const userText =
    latestHumanMsg && typeof latestHumanMsg.content === 'string'
      ? latestHumanMsg.content.trim()
      : '';

  if (!userText || userText.length < 4) {
    return {};
  }

  try {
    const existingList =
      state.longTermMemories.length > 0
        ? state.longTermMemories.map((f) => `- ${f}`).join('\n')
        : 'None';

    const extractionPrompt = `You are a long-term memory extractor for an AI assistant.
Analyze the user's latest message and extract ONLY durable, personal facts or preferences that will remain useful in future conversations (e.g. name, profession, tech stack, projects, location, formatting/coding preferences).

Rules:
- Do NOT extract temporary questions, greetings, or facts already listed under EXISTING MEMORIES.
- Return ONLY a valid JSON array of short strings. If there is nothing new to save, return [].

EXISTING MEMORIES:
${existingList}

LATEST USER MESSAGE:
${userText}

JSON ARRAY:`;

    const response = await extractorLlm.invoke(extractionPrompt);
    const rawContent = typeof response.content === 'string' ? response.content.trim() : '[]';
    const cleanedJson = rawContent
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const parsed: unknown = JSON.parse(cleanedJson);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return {};
    }

    const newFacts = parsed
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .slice(0, 5);

    const now = new Date().toISOString();
    await Promise.all(
      newFacts.map((fact) => {
        const key = crypto
          .createHash('sha256')
          .update(fact.toLowerCase().trim())
          .digest('hex')
          .slice(0, 16);
        return store.put(['memories', userId], key, {
          fact: fact.trim(),
          updatedAt: now,
        });
      })
    );
  } catch (error) {
    // Non-fatal: never interrupt the chat flow if memory extraction fails
    console.error('saveMemoryNode failed:', error);
  }

  return {};
}
