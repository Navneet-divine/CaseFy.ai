import { ChatGroq } from '@langchain/groq';

/**
 * Primary streaming ChatGroq model for user-facing responses.
 */
export const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: 'openai/gpt-oss-120b',
  temperature: 0.7,
  maxTokens: 2048,
  streaming: true,
});

/**
 * Non-streaming deterministic ChatGroq model for background memory extraction.
 */
export const extractorLlm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: 'openai/gpt-oss-120b',
  temperature: 0,
  maxTokens: 300,
  streaming: false,
});
