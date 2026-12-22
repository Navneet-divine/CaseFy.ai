import { Response } from 'express';
import { AIMessage, HumanMessage, RemoveMessage } from '@langchain/core/messages';
import prisma from '../lib/prisma.js';
import { AuthRequest } from '../middleware/auth.middleware.js';
import { chatGraph } from '../ai/graph.js';
import { ensureCheckpointerSetup } from '../ai/memory/checkpointer.js';
import { ensureStoreSetup } from '../ai/memory/store.js';
import { getModelConfig, MODEL_REGISTRY } from '../ai/models.js';
import { countTextTokens } from '../ai/utils/tokens.js';
import { generateChatTitle } from '../utils/memory.js';

const TOOL_STATUS_LABELS: Record<string, string> = {
  casefy_web_search: 'Searching the web...',
  casefy_get_weather: 'Checking live weather...',
  casefy_generate_image: 'Generating image...',
  casefy_generate_pdf: 'Generating PDF...',
  casefy_generate_ppt: 'Generating presentation...',
};

/**
 * Chat Completion Controller powered by LangGraph
 * (START -> loadMemoryNode -> chatNode -> saveMemoryNode -> END)
 * with PostgreSQL Checkpointer (Short-Term), PostgresStore (Long-Term),
 * and per-model Token Window & Overflow Protection.
 */
export async function chatHandler(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const { prompt, conversationId, modelId, editMessageId } = req.body;

    // Input Validation
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Prompt is required and must be a non-empty string.',
      });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({
        success: false,
        error: 'GROQ_API_KEY is not configured in backend environment.',
      });
    }

    // Resolve model config & enforce single-prompt token limit before calling LLM
    const modelConfig = getModelConfig(modelId);
    const promptTokens = countTextTokens(prompt.trim(), modelConfig.tokenizer);
    const maxPromptTokens = Math.floor(modelConfig.maxInputTokens * 0.85);

    if (promptTokens > maxPromptTokens) {
      return res.status(400).json({
        success: false,
        error: `Your message (~${promptTokens.toLocaleString()} tokens) exceeds the safe input limit for ${modelConfig.label} (~${maxPromptTokens.toLocaleString()} tokens). Please shorten it or split it into smaller parts.`,
      });
    }

    // 1. Find or create the conversation
    let conversation;
    if (conversationId) {
      conversation = await prisma.conversation.findFirst({
        where: { id: conversationId, userId },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!conversation) {
        return res.status(404).json({ success: false, error: 'Conversation not found' });
      }
    } else {
      conversation = await prisma.conversation.create({
        data: {
          userId,
          title: generateChatTitle(prompt),
        },
        include: {
          messages: true,
        },
      });
    }

    // Ensure LangGraph checkpoint & store tables exist
    await Promise.all([ensureCheckpointerSetup(), ensureStoreSetup()]);

    const threadConfig = {
      configurable: {
        thread_id: conversation.id,
        user_id: userId,
        model_id: modelConfig.id,
      },
    };

    // If editing an earlier user message, truncate Prisma messages & rewind LangGraph state
    if (editMessageId && typeof editMessageId === 'string') {
      const targetMsg = conversation.messages.find(
        (m) => m.id === editMessageId && m.role === 'user'
      );

      if (targetMsg) {
        await prisma.message.deleteMany({
          where: {
            conversationId: conversation.id,
            createdAt: { gte: targetMsg.createdAt },
          },
        });

        const keptMessages = conversation.messages
          .filter((m) => m.createdAt < targetMsg.createdAt)
          .map((m) =>
            m.role === 'user'
              ? new HumanMessage(m.content)
              : new AIMessage(m.content)
          );

        const currentState = await chatGraph.getState(threadConfig);
        const existingGraphMsgs = (currentState?.values?.messages || []) as Array<{ id?: string }>;
        const removeOps = existingGraphMsgs
          .filter((m) => Boolean(m.id))
          .map((m) => new RemoveMessage({ id: m.id! }));

        if (removeOps.length > 0 || keptMessages.length > 0) {
          await chatGraph.updateState(threadConfig, {
            messages: [...removeOps, ...keptMessages],
          });
        }
      }
    }

    // 2. Save the user's message to the database (for UI history)
    const savedUserMessage = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: 'user',
        content: prompt.trim(),
      },
    });

    // 3. Set up SSE streaming headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Notify client of the active conversation ID, title, model, and saved userMessageId
    res.write(
      `data: ${JSON.stringify({
        type: 'meta',
        conversationId: conversation.id,
        title: conversation.title,
        modelId: modelConfig.id,
        userMessageId: savedUserMessage.id,
      })}\n\n`
    );

    // 4. Stream from LangGraph
    const eventStream = await chatGraph.stream(
      { messages: [new HumanMessage(prompt.trim())] },
      {
        ...threadConfig,
        streamMode: 'messages',
      }
    );

    let fullAssistantResponse = '';

    for await (const [messageChunk, metadata] of eventStream) {
      // Only stream tokens generated by chatNode (skip background saveMemoryNode output)
      if (metadata?.langgraph_node !== 'chatNode') continue;

      // Notify frontend immediately when LLM triggers an MCP tool
      const toolChunks = (messageChunk as any)?.tool_call_chunks;
      if (Array.isArray(toolChunks)) {
        for (const tc of toolChunks) {
          if (tc?.name && TOOL_STATUS_LABELS[tc.name]) {
            res.write(
              `data: ${JSON.stringify({
                type: 'status',
                tool: tc.name,
                label: TOOL_STATUS_LABELS[tc.name],
              })}\n\n`
            );
          }
        }
      }

      const delta =
        typeof messageChunk.content === 'string' ? messageChunk.content : '';
      if (delta) {
        fullAssistantResponse += delta;
        res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
      }
    }

    // 7. Persist assistant response to PostgreSQL
    if (fullAssistantResponse.trim()) {
      await prisma.message.create({
        data: {
          conversationId: conversation.id,
          role: 'assistant',
          content: fullAssistantResponse.trim(),
        },
      });

      await prisma.conversation.update({
        where: { id: conversation.id },
        data: { updatedAt: new Date() },
      });
    }

    // Signal completion
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (error: any) {
    console.error('chatHandler error:', error);
    const status = error?.status || error?.response?.status;
    const rawMsg = String(error?.message || '');

    let friendlyError = 'Internal Server Error';
    let httpStatus = 500;

    if (status === 404 || /model_not_found|does not exist/i.test(rawMsg)) {
      httpStatus = 404;
      friendlyError =
        'The selected model is unavailable on your Groq account. Please switch models and try again.';
    } else if (status === 429 || /rate limit|tpm|too many requests/i.test(rawMsg)) {
      httpStatus = 429;
      friendlyError =
        'Rate limit reached on the AI provider. Please wait a few seconds and try again.';
    } else if (
      status === 413 ||
      /context_length_exceeded|payload too large|token/i.test(rawMsg)
    ) {
      httpStatus = 413;
      friendlyError =
        'This request exceeded the model token limit. Please shorten your prompt or start a new chat.';
    }

    if (!res.headersSent) {
      res.status(httpStatus).json({ success: false, error: friendlyError });
    } else {
      res.write(`data: ${JSON.stringify({ error: friendlyError })}\n\n`);
      res.end();
    }
  }
}

/**
 * List available AI models and their context window limits for the frontend selector
 */
export async function getAvailableModels(_req: AuthRequest, res: Response) {
  const models = Object.values(MODEL_REGISTRY).map((m) => ({
    id: m.id,
    label: m.label,
    provider: m.provider,
    contextWindow: m.contextWindow,
    maxInputTokens: m.maxInputTokens,
    maxOutputTokens: m.maxOutputTokens,
  }));
  res.status(200).json({ models });
}

/**
 * List all conversations for the authenticated user (for sidebar history)
 */
export async function getConversations(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const conversations = await prisma.conversation.findMany({
      where: { userId },
      orderBy: [{ isPinned: 'desc' }, { updatedAt: 'desc' }],
      select: {
        id: true,
        title: true,
        isPinned: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { messages: true },
        },
      },
    });

    res.status(200).json({ conversations });
  } catch (error) {
    console.error('getConversations error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

/**
 * Get a specific conversation and all of its messages (for loading past chat)
 */
export async function getConversationById(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    const id = req.params.id as string;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id, userId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    res.status(200).json({ conversation });
  } catch (error) {
    console.error('getConversationById error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

/**
 * Delete a conversation (messages cascade delete)
 */
export async function deleteConversation(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    const id = req.params.id as string;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id, userId },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    await prisma.conversation.delete({
      where: { id },
    });

    res.status(200).json({ message: 'Conversation deleted successfully' });
  } catch (error) {
    console.error('deleteConversation error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

/**
 * Rename a conversation title
 */
export async function renameConversation(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    const id = req.params.id as string;
    const { title } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!title || typeof title !== 'string' || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id, userId },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const updated = await prisma.conversation.update({
      where: { id },
      data: { title: title.trim() },
    });

    res.status(200).json({ conversation: updated });
  } catch (error) {
    console.error('renameConversation error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}

/**
 * Toggle pin status of a conversation
 */
export async function togglePinConversation(req: AuthRequest, res: Response) {
  try {
    const userId = req.user?.userId;
    const id = req.params.id as string;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const conversation = await prisma.conversation.findFirst({
      where: { id, userId },
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const nextPinned =
      typeof req.body?.isPinned === 'boolean'
        ? req.body.isPinned
        : !conversation.isPinned;

    const updated = await prisma.conversation.update({
      where: { id },
      data: { isPinned: nextPinned },
    });

    res.status(200).json({ conversation: updated });
  } catch (error) {
    console.error('togglePinConversation error:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
}
