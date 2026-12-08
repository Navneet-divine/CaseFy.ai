import { ChatGroq } from '@langchain/groq';

export type TokenizerType = 'o200k_base' | 'cl100k_base' | 'approx';
export type ModelProvider = 'groq' | 'openai' | 'google';

export interface ModelConfig {
  id: string;
  label: string;
  provider: ModelProvider;
  /** True architectural context window of the model */
  contextWindow: number;
  /** Safe per-request input token ceiling (respects provider/tier TPM limits) */
  maxInputTokens: number;
  /** Max tokens reserved for the assistant's completion */
  maxOutputTokens: number;
  tokenizer: TokenizerType;
}

export const DEFAULT_MODEL_ID = 'openai/gpt-oss-120b';

/**
 * Central Model Registry.
 * Add new models here with their exact context window, safe input budget, and tokenizer.
 */
export const MODEL_REGISTRY: Record<string, ModelConfig> = {
  'openai/gpt-oss-120b': {
    id: 'openai/gpt-oss-120b',
    label: 'GPT-OSS 120B (Groq)',
    provider: 'groq',
    contextWindow: 131_072,
    maxInputTokens: 5_500, // Leaves 2,048 output tokens safely under Groq Free Tier 8,000 TPM
    maxOutputTokens: 2_048,
    tokenizer: 'o200k_base',
  },
  'openai/gpt-oss-20b': {
    id: 'openai/gpt-oss-20b',
    label: 'GPT-OSS 20B (Fast)',
    provider: 'groq',
    contextWindow: 131_072,
    maxInputTokens: 5_500,
    maxOutputTokens: 2_048,
    tokenizer: 'o200k_base',
  },
  'qwen/qwen3.8-27b': {
    id: 'qwen/qwen3.8-27b',
    label: 'Qwen 3.8 27B (Groq)',
    provider: 'groq',
    contextWindow: 131_072,
    maxInputTokens: 5_500,
    maxOutputTokens: 2_048,
    tokenizer: 'cl100k_base',
  },
};

export function getModelConfig(modelId?: string): ModelConfig {
  if (modelId && MODEL_REGISTRY[modelId]) {
    return MODEL_REGISTRY[modelId];
  }
  return MODEL_REGISTRY[DEFAULT_MODEL_ID];
}

const chatModelCache = new Map<string, ChatGroq>();

/**
 * Returns a cached streaming ChatGroq instance configured for the given ModelConfig.
 */
export function getChatModel(modelConfig: ModelConfig): ChatGroq {
  const cached = chatModelCache.get(modelConfig.id);
  if (cached) return cached;

  const instance = new ChatGroq({
    apiKey: process.env.GROQ_API_KEY,
    model: modelConfig.id,
    temperature: 0.7,
    maxTokens: modelConfig.maxOutputTokens,
    streaming: true,
  });

  chatModelCache.set(modelConfig.id, instance);
  return instance;
}
