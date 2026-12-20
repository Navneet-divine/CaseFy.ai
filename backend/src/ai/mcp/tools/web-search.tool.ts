import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

async function searchWithTavily(
  query: string,
  maxResults: number,
  apiKey: string
): Promise<SearchResultItem[]> {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      max_results: maxResults,
      include_answer: false,
    }),
  });

  if (!response.ok) {
    throw new Error(`Tavily search failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };

  return (data.results ?? []).map((r) => ({
    title: r.title || 'Untitled',
    url: r.url || '',
    snippet: r.content || '',
  }));
}

/**
 * Registers the `web_search` tool onto the CaseFy MCP server.
 */
export function registerWebSearchTool(server: McpServer) {
  server.tool(
    'web_search',
    'Search the live web using Tavily for current news, recent events, facts, and documentation.',
    {
      query: z.string().min(1).describe('The search query to look up on the web'),
      maxResults: z
        .number()
        .int()
        .min(1)
        .max(10)
        .optional()
        .default(5)
        .describe('Maximum number of search results to return (default 5)'),
    },
    async ({ query, maxResults }) => {
      try {
        const tavilyKey = process.env.TAVILY_API_KEY?.trim();
        if (!tavilyKey) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'TAVILY_API_KEY is not configured in backend environment.',
              },
            ],
          };
        }

        const results = await searchWithTavily(query, maxResults, tavilyKey);

        if (results.length === 0) {
          return {
            content: [
              {
                type: 'text',
                text: `No web search results found for "${query}".`,
              },
            ],
          };
        }

        const formatted = results
          .map(
            (r, idx) =>
              `${idx + 1}. **${r.title}**\nURL: ${r.url}\nSnippet: ${r.snippet}`
          )
          .join('\n\n');

        return {
          content: [{ type: 'text', text: formatted }],
        };
      } catch (error: any) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Web search failed: ${error?.message || 'Unknown error'}`,
            },
          ],
        };
      }
    }
  );
}
