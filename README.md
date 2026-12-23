# CaseFy.ai — Legal AI Platform & LangGraph MCP Chatbot

CaseFy.ai is a full-stack Legal AI & Conversational Assistant platform built with **Next.js (App Router)**, **Express + TypeScript**, **Neon PostgreSQL (Prisma)**, **LangGraph.js**, and **MCP (Model Context Protocol)** powered by **Groq**.

---

## 🏗️ Tech Stack

- **Frontend:** Next.js (App Router), React, Tailwind CSS, Shadcn UI, `react-markdown` + `remark-gfm`
- **Backend:** Node.js, Express, TypeScript (ESM), Vitest
- **AI Orchestration:** [LangGraph.js](https://langchain-ai.github.io/langgraphjs/) (`@langchain/langgraph`, `@langchain/langgraph-checkpoint-postgres`, `@langchain/groq`)
- **Tool Protocol (MCP):** `@modelcontextprotocol/sdk` + `@langchain/mcp-adapters` (`MCPAdapter` over `stdio`)
- **Selectable Models:** `openai/gpt-oss-120b` (default), `openai/gpt-oss-20b`, `qwen/qwen3.8-27b`
- **Live MCP Tools:** Tavily Web Search (+ images), Open-Meteo Live Weather, Cloudflare Workers AI (`FLUX.1-schnell`) Image Generation, `pdfkit` PDF Document Generation, and `pptxgenjs` PowerPoint (`.pptx`) Generation (assets hosted on Cloudinary under `casefy/images`, `casefy/pdfs`, `casefy/ppts`)
- **Database & ORM:** Neon PostgreSQL + Prisma ORM + `PostgresSaver` & `PostgresStore`

---

## 📁 Project Structure

```text
CaseFy.ai/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma                  # User, Case, File, FileChunk, Conversation (isPinned), Message, UserIntegration
│   ├── tests/                             # Vitest unit & MCP discovery tests (`npm test`)
│   │   ├── models.test.ts
│   │   ├── tokens.test.ts
│   │   └── mcp.test.ts
│   └── src/
│       ├── ai/                            # LangGraph AI Workflow, Memory, Token Guard & MCP
│       │   ├── models.ts                  # MODEL_REGISTRY, getModelConfig(), getChatModel()
│       │   ├── llm.ts                     # Non-streaming extractorLlm for Long-Term Memory
│       │   ├── state.ts                   # ChatStateAnnotation (messages + longTermMemories)
│       │   ├── graph.ts                   # ReAct StateGraph compiled with { checkpointer, store }
│       │   ├── mcp/                       # Custom MCP Server, Tools & LangGraph Adapter
│       │   │   ├── index.ts               # MCPAdapter client & toolset cache
│       │   │   ├── servers/
│       │   │   │   └── casefy.server.ts   # Root CaseFy MCP server (stdio)
│       │   │   └── tools/
│       │   │       ├── web-search.tool.ts       # Tavily live search + images
│       │   │       ├── weather.tool.ts          # Open-Meteo live weather
│       │   │       ├── image-generator.tool.ts  # Cloudflare FLUX.1 + Cloudinary (`casefy/images`)
│       │   │       ├── pdf-generator.tool.ts    # pdfkit multi-page PDF + Cloudinary (`casefy/pdfs`)
│       │   │       └── ppt-generator.tool.ts    # pptxgenjs 16:9 PPTX + Cloudinary (`casefy/ppts`)
│       │   ├── memory/
│       │   │   ├── checkpointer.ts        # Short-Term Memory (PostgresSaver per thread_id)
│       │   │   └── store.ts               # Long-Term Memory (PostgresStore per userId)
│       │   ├── nodes/
│       │   │   ├── loadMemory.node.ts     # Loads Long-Term Memories from PostgresStore
│       │   │   ├── chat.node.ts           # Token-trimmed LLM + bound MCP tools
│       │   │   ├── mcpTool.node.ts        # Lazy ToolNode executing MCP tools
│       │   │   └── saveMemory.node.ts     # Extracts & saves new user facts
│       │   └── utils/
│       │       └── tokens.ts              # js-tiktoken counter & trimMessagesToBudget()
│       ├── controllers/
│       │   ├── chat.controller.ts         # Auth, overflow guard, edit/rewind, SSE status & streaming
│       │   └── integration.controller.ts  # Gmail OAuth 2.0 connect, callback, list, disconnect
│       ├── routes/
│       │   ├── chat.routes.ts             # /api/chat, /api/chat/models, /api/chat/conversations
│       │   └── integration.routes.ts      # /api/integrations & /api/integrations/google/*
│       ├── services/
│       │   └── googleIntegration.service.ts # Signed OAuth state, token exchange & auto-refresh
│       └── utils/
│           ├── ai.ts                      # CASEFY_SYSTEM_PROMPT
│           └── crypto.ts                  # AES-256-GCM encryption for user OAuth tokens
└── frontend/
    ├── app/chatbot/                       # /chatbot & /chatbot/[id] dynamic route
    ├── app/integrations/                  # /integrations Gmail OAuth connector page
    ├── components/
    │   ├── AIChatbot.tsx                  # SSE stream, status pills, split-pane PDF/PPTX preview, model selector, token counter, edit/copy
    │   ├── MarkdownRenderer.tsx           # Code blocks, tables, rounded images + PDF/PPTX cards (Preview, Live Link, Download)
    │   └── Sidebar.tsx                    # Pinned Chats, Rename, Delete, sliding titles, auto-hide scrollbar, Integrations link
    └── context/
        └── AppContext.tsx                 # In-memory conversation cache across tab navigation
```

---

## 🔀 Current LangGraph + MCP Workflow

```mermaid
flowchart LR
    A(["START"]) --> B["loadMemoryNode"]
    B --> C["chatNode (Token Guard + Model Selector + Bound MCP Tools)"]
    C -- "tool_calls" --> D["mcpToolNode (web_search / get_weather / generate_image / generate_pdf / generate_ppt)"]
    D --> C
    C -- "final reply" --> E["saveMemoryNode"]
    E --> F(["END"])
```

---

## 🔌 Chatbot API Endpoints (`/api/chat`)

All endpoints are protected by `isAuthenticated`:

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/chat` | Streams AI response + live tool status over SSE, handles `editMessageId` rewind, and persists messages. |
| `GET` | `/api/chat/models` | Lists available models and their context window / input limits from `MODEL_REGISTRY`. |
| `GET` | `/api/chat/conversations` | Lists conversations ordered by `isPinned DESC, updatedAt DESC`. |
| `GET` | `/api/chat/conversations/:id` | Fetches a conversation and its chronological messages. |
| `PATCH` | `/api/chat/conversations/:id` | Renames a conversation title. |
| `PATCH` | `/api/chat/conversations/:id/pin` | Pins or unpins a conversation. |
| `DELETE` | `/api/chat/conversations/:id` | Deletes a conversation and cascades to its messages. |

---

## 🚀 Running & Testing Locally

### Backend
```bash
cd backend
npm install
npx prisma generate
npm test      # Runs Vitest unit & MCP discovery tests
npm run dev
```

### Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## 🗺️ Next Roadmap Steps
- **Human-in-the-Loop (HITL) Approval:** `interrupt()` / `Command({ resume })` before side-effect actions (Email, Social).
- **Multi-Agent Supervisor & More Tools:** PPT Generation, Legal Case RAG Analyzer, Email Agent, and Social Agent.
- **Production Hardening:** Input guardrails, rate-limit retries, and fallback providers.

For detailed chatbot architecture notes, see [chatbot.md](file:///Users/navneetkushwaha/Developers/CaseFy.ai/chatbot.md).
