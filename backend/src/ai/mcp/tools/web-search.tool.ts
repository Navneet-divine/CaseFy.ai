import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

interface TavilySearchOutput {
  results: SearchResultItem[];
  images: string[];
}

async function searchWithTavily(
  query: string,
  maxResults: number,
  apiKey: string
): Promise<TavilySearchOutput> {
  const response = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      max_results: maxResults,
      include_answer: false,
      include_images: true,
    }),
  });

  if (!response.ok) {
    throw new Error(`Tavily search failed with status ${response.status}`);
  }

  const data = (await response.json()) as {
    results?: Array<{ title?: string; url?: string; content?: string }>;
    images?: Array<string | { url?: string }>;
  };

  const results = (data.results ?? []).map((r) => {
    const raw = (r.content || '').replace(/\s+/g, ' ').trim();
    return {
      title: r.title || 'Untitled',
      url: r.url || '',
      snippet: raw.length > 350 ? `${raw.slice(0, 350)}...` : raw,
    };
  });

  const images = (data.images ?? [])
    .map((img) => (typeof img === 'string' ? img : img?.url || ''))
    .filter((url) => url.startsWith('http'));

  return { results, images };
}

/**
 * Registers the `web_search` tool onto the CaseFy MCP server.
 */
export function registerWebSearchTool(server: McpServer) {
  server.tool(
    'web_search',
    'Search the live web using Tavily for current news, products, purchase links, facts, and relevant images.',
    {
      query: z.string().min(1).describe('The search query to look up on the web'),
      maxResults: z
        .number()
        .int()
        .min(1)
        .max(5)
        .optional()
        .default(3)
        .describe('Maximum number of search results to return (default 3)'),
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

        const { results, images } = await searchWithTavily(query, maxResults, tavilyKey);

        if (results.length === 0 && images.length === 0) {
          return {
            content: [
              {
                type: 'text',
                text: `No web search results found for "${query}".`,
              },
            ],
          };
        }

        const formattedResults = results
          .map(
            (r, idx) =>
              `${idx + 1}. **${r.title}**\nURL: ${r.url}\nSnippet: ${r.snippet}`
          )
          .join('\n\n');

        const formattedImages =
          images.length > 0
            ? `\n\nImages:\n${images
              .slice(0, 2)
              .map((url, idx) => `${idx + 1}. ${url}`)
              .join('\n')}`
            : '';

        return {
          content: [{ type: 'text', text: `${formattedResults}${formattedImages}` }],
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
