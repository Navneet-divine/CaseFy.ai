import { describe, it, expect, afterAll } from 'vitest';
import {
  getAllMcpTools,
  getMcpToolsByNames,
  mcpAdapter,
} from '../src/ai/mcp/index.js';

describe('CaseFy MCP Server & Tool Discovery (mcp/index.ts)', () => {
  afterAll(async () => {
    await mcpAdapter.close();
  });

  it('discovers all registered CaseFy MCP tools', async () => {
    const tools = await getAllMcpTools();
    const names = tools.map((t) => t.name);

    expect(names).toContain('casefy_web_search');
    expect(names).toContain('casefy_get_weather');
    expect(names).toContain('casefy_generate_image');
    expect(names).toContain('casefy_generate_pdf');
    expect(names).toContain('casefy_generate_ppt');
  }, 15000);

  it('filters MCP tools cleanly by tool name', async () => {
    const weatherOnly = await getMcpToolsByNames(['get_weather']);
    expect(weatherOnly).toHaveLength(1);
    expect(weatherOnly[0].name).toBe('casefy_get_weather');
  });
});
