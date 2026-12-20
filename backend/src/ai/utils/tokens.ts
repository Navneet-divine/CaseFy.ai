import { getEncoding, type Tiktoken } from 'js-tiktoken';
import type { BaseMessage } from '@langchain/core/messages';
import type { ModelConfig, TokenizerType } from '../models.js';

const encoderCache = new Map<string, Tiktoken>();

function getEncoder(name: 'o200k_base' | 'cl100k_base'): Tiktoken {
  let enc = encoderCache.get(name);
  if (!enc) {
    enc = getEncoding(name);
    encoderCache.set(name, enc);
  }
  return enc;
}

/**
 * Counts tokens in plain text using the model's configured tokenizer.
 */
export function countTextTokens(text: string, tokenizer: TokenizerType): number {
  if (!text) return 0;

  if (tokenizer === 'approx') {
    // Conservative ~3.5 chars/token estimate for non-OpenAI models
    return Math.ceil(text.length / 3.5);
  }

  try {
    return getEncoder(tokenizer).encode(text).length;
  } catch {
    return Math.ceil(text.length / 3.5);
  }
}

/**
 * Counts tokens for a LangChain BaseMessage including ~4 tokens of role/framing overhead.
 */
export function countMessageTokens(message: BaseMessage, tokenizer: TokenizerType): number {
  const contentText =
    typeof message.content === 'string'
      ? message.content
      : JSON.stringify(message.content ?? '');

  return countTextTokens(contentText, tokenizer) + 4;
}

export interface TrimResult {
  trimmedMessages: BaseMessage[];
  totalInputTokens: number;
  droppedCount: number;
}

/**
 * Trims conversation history (newest -> oldest) so `systemPrompt + trimmedMessages`
 * fits strictly inside `modelConfig.maxInputTokens`.
 * Always preserves at least the newest message if it fits within budget.
 */
export function trimMessagesToBudget(
  messages: BaseMessage[],
  systemPrompt: string,
  modelConfig: ModelConfig
): TrimResult {
  const systemTokens = countTextTokens(systemPrompt, modelConfig.tokenizer) + 4;
  const historyBudget = Math.max(0, modelConfig.maxInputTokens - systemTokens);

  const selectedReversed: BaseMessage[] = [];
  let usedHistoryTokens = 0;

  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    const msgTokens = countMessageTokens(msg, modelConfig.tokenizer);

    if (usedHistoryTokens + msgTokens <= historyBudget) {
      selectedReversed.push(msg);
      usedHistoryTokens += msgTokens;
    } else if (selectedReversed.length === 0) {
      // Never drop the brand-new user message; allow it through as the sole message
      selectedReversed.push(msg);
      usedHistoryTokens += msgTokens;
      break;
    } else {
      break;
    }
  }

  const trimmedMessages = selectedReversed.reverse();

  // Never start a trimmed window with an orphan ToolMessage (without its AIMessage tool_call)
  while (trimmedMessages.length > 1 && trimmedMessages[0].getType() === 'tool') {
    const removed = trimmedMessages.shift()!;
    usedHistoryTokens -= countMessageTokens(removed, modelConfig.tokenizer);
  }

  return {
    trimmedMessages,
    totalInputTokens: systemTokens + usedHistoryTokens,
    droppedCount: messages.length - trimmedMessages.length,
  };
}
