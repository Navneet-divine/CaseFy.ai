import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';

/**
 * Registers the `generate_image` tool onto the CaseFy MCP server.
 * Generates an image using Cloudflare Workers AI (`@cf/black-forest-labs/flux-1-schnell`)
 * and uploads it to Cloudinary (`casefy-generated-images`).
 */
export function registerImageGeneratorTool(server: McpServer) {
  server.tool(
    'generate_image',
    'Generate a high-quality AI image from a text description using FLUX.1 schnell and return its hosted image URL.',
    {
      prompt: z
        .string()
        .min(1)
        .describe('Detailed visual description of the image to generate'),
    },
    async ({ prompt }) => {
      try {
        const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
        const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
        const cloudKey = process.env.CLOUDINARY_API_KEY?.trim();
        const cloudSecret = process.env.CLOUDINARY_API_SECRET?.trim();

        if (!accountId || !apiToken) {
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: 'CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN is not configured in backend environment.',
              },
            ],
          };
        }

        if (!cloudName || !cloudKey || !cloudSecret) {
          return {
            isError: true,
            content: [
              { type: 'text', text: 'Cloudinary environment variables are not configured.' },
            ],
          };
        }

        cloudinary.config({
          cloud_name: cloudName,
          api_key: cloudKey,
          api_secret: cloudSecret,
        });

        const cleanedPrompt = prompt.trim();
        const cfRes = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              prompt: cleanedPrompt,
              steps: 4,
            }),
          }
        );

        const cfData = (await cfRes.json()) as {
          success?: boolean;
          result?: { image?: string };
          errors?: Array<{ message?: string }>;
        };

        if (!cfRes.ok || !cfData.success || !cfData.result?.image) {
          const errDetail =
            cfData.errors?.map((e) => e.message).filter(Boolean).join(', ') ||
            `HTTP ${cfRes.status}`;
          return {
            isError: true,
            content: [
              {
                type: 'text',
                text: `Cloudflare FLUX.1 image generation failed: ${errDetail}`,
              },
            ],
          };
        }

        const dataUri = `data:image/jpeg;base64,${cfData.result.image}`;
        const uploadResult = await cloudinary.uploader.upload(dataUri, {
          folder: 'casefy-generated-images',
          resource_type: 'image',
        });

        return {
          content: [
            {
              type: 'text',
              text: `Image URL: ${uploadResult.secure_url}\nReply with ONLY a brief 1-sentence note and this exact Markdown (copy the URL verbatim, do not shorten or alter it):\n![Generated Image](${uploadResult.secure_url})`,
            },
          ],
        };
      } catch (error: any) {
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: `Image generation failed: ${error?.message || 'Unknown error'}`,
            },
          ],
        };
      }
    }
  );
}
