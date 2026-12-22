import type { LangGraphRunnableConfig } from '@langchain/langgraph';
import { SystemMessage } from '@langchain/core/messages';
import { getChatModel, getModelConfig } from '../models.js';
import { getMcpToolsByNames } from '../mcp/index.js';
import { trimMessagesToBudget } from '../utils/tokens.js';
import { CASEFY_SYSTEM_PROMPT } from '../../utils/ai.js';
import type { ChatState } from '../state.js';

/**
 * Primary chat node:
 * 1. Resolves the selected model's config & context budget from `config.configurable.model_id`
 * 2. Injects Long-Term Memories into the SystemMessage
 * 3. Trims Short-Term thread messages (`state.messages`) to fit `modelConfig.maxInputTokens`
 * 4. Binds MCP tools (`web_search`) and invokes the model
 */
export async function chatNode(
  state: ChatState,
  config: LangGraphRunnableConfig
) {
  const modelId = config.configurable?.model_id as string | undefined;
  const modelConfig = getModelConfig(modelId);
  const baseModel = getChatModel(modelConfig);

  let systemPrompt = CASEFY_SYSTEM_PROMPT;

  if (state.longTermMemories && state.longTermMemories.length > 0) {
    const memoryBullets = state.longTermMemories.map((fact) => `- ${fact}`).join('\n');
    systemPrompt += `\n\n[LONG-TERM USER MEMORY]\nUse these known facts and preferences about the user across conversations:\n${memoryBullets}`;
  }

  const { trimmedMessages, totalInputTokens, droppedCount } = trimMessagesToBudget(
    state.messages,
    systemPrompt,
    modelConfig
  );

  if (droppedCount > 0) {
    console.log(
      `[TokenGuard] Model=${modelConfig.id} | Trimmed ${droppedCount} older messages | Input=${totalInputTokens}/${modelConfig.maxInputTokens} tokens`
    );
  }

  let tools: Awaited<ReturnType<typeof getMcpToolsByNames>> = [];
  try {
    tools = await getMcpToolsByNames(['web_search', 'get_weather', 'generate_image', 'generate_pdf', 'generate_ppt']);
  } catch (err) {
    console.error('Failed to load MCP tools, falling back to base model:', err);
  }
  const model = tools.length > 0 ? baseModel.bindTools(tools) : baseModel;

  const response = await model.invoke([
    new SystemMessage(systemPrompt),
    ...trimmedMessages,
  ]);

  return { messages: [response] };
}
