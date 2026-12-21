import { describe, it, expect } from 'vitest';
import { AIMessage, HumanMessage, ToolMessage } from '@langchain/core/messages';
import { countTextTokens, trimMessagesToBudget } from '../src/ai/utils/tokens.js';
import type { ModelConfig } from '../src/ai/models.js';

const testModelConfig: ModelConfig = {
  id: 'test-model',
  label: 'Test Model',
  provider: 'groq',
  contextWindow: 10000,
  maxInputTokens: 120,
  maxOutputTokens: 100,
  tokenizer: 'o200k_base',
};

describe('Token Counter & Context Trimmer (tokens.ts)', () => {
  it('counts tokens accurately for plain text', () => {
    expect(countTextTokens('', 'o200k_base')).toBe(0);
    expect(countTextTokens('Hello world', 'o200k_base')).toBeGreaterThan(0);
    expect(countTextTokens('Hello world', 'approx')).toBeGreaterThan(0);
  });

  it('trims older messages while keeping the newest messages within budget', () => {
    const messages = [
      new HumanMessage('First old message '.repeat(40)),
      new AIMessage('First old reply '.repeat(40)),
      new HumanMessage('Latest question'),
    ];

    const result = trimMessagesToBudget(messages, 'System prompt', testModelConfig);

    expect(result.trimmedMessages.length).toBe(1);
    expect(result.trimmedMessages[0].content).toBe('Latest question');
    expect(result.droppedCount).toBe(2);
    expect(result.totalInputTokens).toBeLessThanOrEqual(testModelConfig.maxInputTokens);
  });

  it('strips orphan ToolMessage at the start of a trimmed window', () => {
    const messages = [
      new HumanMessage('Search for weather '.repeat(20)),
      new AIMessage({
        content: '',
        tool_calls: [{ id: 'call_1', name: 'casefy_get_weather', args: { city: 'Delhi' } }],
      }),
      new ToolMessage({ content: '16°C in Delhi', tool_call_id: 'call_1' }),
      new AIMessage('It is 16°C in Delhi.'),
      new HumanMessage('Thanks!'),
    ];

    const tightConfig: ModelConfig = { ...testModelConfig, maxInputTokens: 70 };
    const result = trimMessagesToBudget(messages, 'System', tightConfig);

    expect(result.trimmedMessages[0].getType()).not.toBe('tool');
    expect(result.trimmedMessages[result.trimmedMessages.length - 1].content).toBe('Thanks!');
  });
});
