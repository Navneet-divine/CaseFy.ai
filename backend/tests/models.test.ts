import { describe, it, expect } from 'vitest';
import {
  DEFAULT_MODEL_ID,
  MODEL_REGISTRY,
  getModelConfig,
} from '../src/ai/models.js';

describe('Model Registry (models.ts)', () => {
  it('returns the exact config for a valid model ID', () => {
    const cfg = getModelConfig('openai/gpt-oss-20b');
    expect(cfg.id).toBe('openai/gpt-oss-20b');
    expect(cfg.provider).toBe('groq');
    expect(cfg.maxInputTokens).toBeGreaterThan(0);
  });

  it('falls back to DEFAULT_MODEL_ID for unknown or undefined model IDs', () => {
    expect(getModelConfig('non-existent-model').id).toBe(DEFAULT_MODEL_ID);
    expect(getModelConfig(undefined).id).toBe(DEFAULT_MODEL_ID);
  });

  it('ensures every registered model has valid token budgets', () => {
    for (const model of Object.values(MODEL_REGISTRY)) {
      expect(model.contextWindow).toBeGreaterThan(model.maxInputTokens);
      expect(model.maxInputTokens).toBeGreaterThan(0);
      expect(model.maxOutputTokens).toBeGreaterThan(0);
    }
  });
});
