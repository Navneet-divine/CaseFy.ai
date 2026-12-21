import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerWebSearchTool } from '../tools/web-search.tool.js';
import { registerWeatherTool } from '../tools/weather.tool.js';
import { registerImageGeneratorTool } from '../tools/image-generator.tool.js';

const server = new McpServer({
  name: 'casefy-mcp-server',
  version: '1.0.0',
});

// Register all CaseFy MCP tools
registerWebSearchTool(server);
registerWeatherTool(server);
registerImageGeneratorTool(server);

const transport = new StdioServerTransport();
await server.connect(transport);
