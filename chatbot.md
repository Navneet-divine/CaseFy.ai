# Production-Ready AI Chatbot Architecture

Welcome to the development log and architecture guide for the **AI Chatbot** in CaseFy.ai. This document tracks our progression from a simple LLM prompt-response cycle to a full autonomous multi-tool agent with **LangGraph** orchestration, Short-Term & Long-Term Memory, **MCP** tools, and upcoming **Human-in-the-Loop (HITL)** agents.

---

## 🗺️ Progressive Learning Roadmap

| Status | Topic | Description |
| :---: | :--- | :--- |
| ✅ | **1. LLM Responses & Real-Time Streaming** | Real-time SSE token streaming, ChatGPT-grade Markdown (tables, copyable code blocks), clean MVC controller & routes, custom Casefy AI identity. |
| ✅ | **2. LangGraph ReAct Workflow** | Migrated chat execution to `@langchain/langgraph`, `@langchain/core`, and `@langchain/groq` (`ChatGroq`) with `streamMode: 'messages'`, `ToolNode`, and conditional ReAct routing. |
| ✅ | **3. PostgreSQL Session Persistence & UX** | Neon PostgreSQL (`Conversation` with `isPinned`, `Message`) via Prisma. Pin/Unpin (`Pinned Chats` section), Rename, Delete, `/chatbot/[id]` routing, and ChatGPT-style **Edit & Regenerate** (with `PostgresSaver` state rewind). |
| ✅ | **4. In-Memory Client Caching & UI State** | React `AppContext` caching for zero-network tab switching, skeleton loaders, input-bar model selector, live token counter, and persistent sidebar state. |
| ✅ | **5. LangGraph Short-Term & Long-Term Memory** | **Short-Term:** `PostgresSaver` checkpointer (`thread_id = conversation.id`). **Long-Term:** `PostgresStore` (`["memories", userId]`) with `loadMemoryNode` & `saveMemoryNode`. |
| ✅ | **6. Context Window Boundaries & Token Limits** | Multi-model `MODEL_REGISTRY`, `js-tiktoken` counting, `trimMessagesToBudget()` with orphan `ToolMessage` guard, `85%` single-prompt overflow guard, and `404`/`413`/`429` handling. |
| ✅ | **7. MCP Server & Live Tools (`web_search`, `get_weather`, `generate_image`, `generate_pdf`, `generate_ppt`)** | Built custom root MCP server (`casefy.server.ts`) using `@modelcontextprotocol/sdk` + `@langchain/mcp-adapters` (`MCPAdapter`), exposing Tavily `web_search`, Open-Meteo `get_weather`, Cloudflare FLUX.1 `generate_image`, `pdfkit` `generate_pdf`, and `pptxgenjs` `generate_ppt` (stored in Cloudinary `casefy/images`, `casefy/pdfs`, `casefy/ppts` with signed `private_download_url`), plus live SSE status pills, ChatGPT-style split-pane preview, and responsive download cards. |
| ✅ | **8. Automated Unit & MCP Testing (Vitest)** | Added `vitest` (`npm test`) covering `models.test.ts`, `tokens.test.ts` (budget trimming + orphan `ToolMessage` guard), and `mcp.test.ts` (live MCP server discovery for all 5 tools). |
| ⏳ | **9. Human-in-the-Loop (HITL) Approval** | Using LangGraph `interrupt()` and `Command({ resume })` to pause before high-risk/side-effect actions (e.g., sending emails, posting to Instagram) until the user approves. |
| ⏳ | **10. Multi-Agent Supervisor & More Tools** | Supervisor routing across specialized agents: **Legal Case RAG Analyzer**, **Email Agent**, and **Social Agent**. |
| ⏳ | **11. Production Hardening** | Input guardrails, structured schema validation, rate-limit retry mechanisms, and fallback providers. |

---

## ⚡ Tech Stack & Architecture

- **LLM Provider:** [Groq Cloud](https://console.groq.com/) (Free Tier, ultra-fast inference).
- **Selectable Models ([`backend/src/ai/models.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/models.ts)):** `openai/gpt-oss-120b` (default), `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` (via `@langchain/groq` `ChatGroq`).
- **AI Orchestration:** [LangGraph.js](https://langchain-ai.github.io/langgraphjs/) (`@langchain/langgraph`, `@langchain/langgraph-checkpoint-postgres`).
- **Tool Protocol (MCP):** `@modelcontextprotocol/sdk` + `@langchain/mcp-adapters` (`MCPAdapter` over `stdio`).
- **Token Counting:** `js-tiktoken` (`o200k_base`, `cl100k_base`, plus `approx` fallback).
- **Database & ORM:** Neon PostgreSQL + Prisma ORM (UI history) + `pg` (`PostgresSaver` & `PostgresStore`).
- **Backend Folder Structure (`backend/src/`):**
  ```text
  backend/src/
  ├── ai/
  │   ├── models.ts                  # `MODEL_REGISTRY`, `getModelConfig()`, `getChatModel()`
  │   ├── llm.ts                     # Non-streaming `extractorLlm` for memory extraction
  │   ├── state.ts                   # `ChatStateAnnotation` (messages + longTermMemories)
  │   ├── graph.ts                   # Compiled `chatGraph` ({ checkpointer, store })
  │   ├── mcp/                       # Custom MCP Server, Tools, and LangGraph Adapter
  │   │   ├── index.ts               # `MCPAdapter` client, `getAllMcpTools()`, `getMcpToolsByNames()`
  │   │   ├── servers/
  │   │   │   └── casefy.server.ts   # Root CaseFy MCP server (`stdio`)
  │   │   └── tools/
  │   │       ├── web-search.tool.ts      # Tavily live web search + images (`casefy_web_search`)
  │   │       ├── weather.tool.ts         # Open-Meteo live weather (`casefy_get_weather`)
  │   │       ├── image-generator.tool.ts # Cloudflare FLUX.1 + Cloudinary (`casefy_generate_image`)
  │   │       ├── pdf-generator.tool.ts   # pdfkit multi-page PDF + Cloudinary (`casefy_generate_pdf`)
  │   │       └── ppt-generator.tool.ts   # pptxgenjs 16:9 PPTX + Cloudinary (`casefy_generate_ppt`)
  │   ├── memory/
  │   │   ├── checkpointer.ts        # Short-Term Memory: PostgresSaver (`thread_id`)
  │   │   └── store.ts               # Long-Term Memory: PostgresStore (`["memories", userId]`)
  │   ├── nodes/
  │   │   ├── loadMemory.node.ts     # Loads user facts from PostgresStore
  │   │   ├── chat.node.ts           # Trims history, binds MCP tools, invokes selected ChatGroq
  │   │   ├── mcpTool.node.ts        # Lazy-initialized `ToolNode` executing MCP tools
  │   │   └── saveMemory.node.ts     # Extracts & saves new user facts via extractorLlm
  │   └── utils/
  │       └── tokens.ts              # `countTextTokens()`, `trimMessagesToBudget()`
  ├── controllers/
  │   ├── chat.controller.ts         # Auth, overflow guard, edit/rewind, LangGraph SSE streaming
  │   └── integration.controller.ts  # Gmail OAuth 2.0 connect, callback, list, disconnect
  ├── routes/
  │   ├── chat.routes.ts             # Mounted at `/api/chat` (protected by `isAuthenticated`)
  │   └── integration.routes.ts      # Mounted at `/api/integrations` (OAuth + token status)
  ├── services/
  │   └── googleIntegration.service.ts # HMAC-signed OAuth state, token exchange & auto-refresh
  ├── utils/
  │   ├── ai.ts                      # `CASEFY_SYSTEM_PROMPT`
  │   └── crypto.ts                  # AES-256-GCM encryption for stored OAuth tokens
  ├── lib/
  │   └── prisma.ts                  # Prisma client
  └── tests/                         # Vitest unit & MCP discovery tests (`npm test`)
      ├── models.test.ts
      ├── tokens.test.ts
      └── mcp.test.ts
  ```
- **Frontend Stack:**
  - Next.js (App Router), React, Tailwind CSS.
  - Route Architecture: [`frontend/app/chatbot/page.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/app/chatbot/page.tsx), [`frontend/app/chatbot/[id]/page.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/app/chatbot/[id]/page.tsx), and [`frontend/app/integrations/page.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/app/integrations/page.tsx).
  - Global In-Memory Cache: [`frontend/context/AppContext.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/context/AppContext.tsx).
  - Markdown Engine: `react-markdown` + `remark-gfm` with custom `CodeBlock` component.
  - Navigation: Shadcn collapsible sidebar ([`frontend/components/Sidebar.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/components/Sidebar.tsx)).

---

## 🔀 LangGraph ReAct Workflow, Dual Memory & MCP

We use **LangGraph `StateGraph`** with PostgreSQL persistence and an MCP-powered `ToolNode` loop:

| Layer | Mechanism | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| **Short-Term Memory** | `PostgresSaver` (`checkpointer`) | Single Conversation (`thread_id`) | Stores all turns (`HumanMessage`, `AIMessage`, `ToolMessage`) in the current thread. |
| **Long-Term Memory** | `PostgresStore` (`store`) | All Conversations (`["memories", userId]`) | Stores durable user facts & preferences across every chat. |
| **Live Tools (MCP)** | `MCPAdapter` + `mcpToolNode` | On-demand via `bindTools` | Executes `casefy_web_search` (Tavily), `casefy_get_weather` (Open-Meteo), `casefy_generate_image` (Cloudflare FLUX.1), `casefy_generate_pdf` (`pdfkit`), and `casefy_generate_ppt` (`pptxgenjs`). |

### Workflow Execution Lifecycle

```mermaid
flowchart TD
    A(["START (HumanMessage + thread_id + user_id + model_id)"]) --> B["PostgresSaver loads thread messages"]
    B --> C["loadMemoryNode: store.search(['memories', userId])"]
    C --> D["chatNode: Trim history + bind MCP tools + invoke ChatGroq"]
    D --> E{"tool_calls > 0?"}
    E -- "Yes" --> F["mcpToolNode: Run casefy_web_search / get_weather / generate_image / generate_pdf / generate_ppt"]
    F --> D
    E -- "No" --> G["Stream final tokens to SSE (filter: langgraph_node === 'chatNode')"]
    E -- "No" --> H["saveMemoryNode: extractorLlm saves new user facts"]
    H --> I(["PostgresSaver saves updated thread state -> END"])
```

---

### Key Implementation Details

1. **Extended Graph State ([`backend/src/ai/state.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/state.ts)):**
   - Combines `MessagesAnnotation.spec` with `longTermMemories: string[]`.
2. **Multi-Model Registry & Token Guard ([`models.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/models.ts) & [`tokens.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/utils/tokens.ts)):**
   - `MODEL_REGISTRY` configures `contextWindow` (`131_072`), safe `maxInputTokens` (`3_500` for `gpt-oss-120b` to accommodate 2-pass tool calls under 8,000 TPM), `maxOutputTokens` (`1_500`), and `tokenizer`.
   - `trimMessagesToBudget()` packs messages **newest $\rightarrow$ oldest** and strips any leading orphan `ToolMessage`.
   - Prompts exceeding `85%` of `maxInputTokens` are rejected cleanly with `400` in `chat.controller.ts` before calling Groq.
3. **MCP Server & Adapter ([`backend/src/ai/mcp/`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/mcp/index.ts)):**
   - `casefy.server.ts` exposes `web_search` (Tavily with compact snippets + images), `get_weather` (Open-Meteo), `generate_image` (Cloudflare Workers AI `@cf/black-forest-labs/flux-1-schnell` -> Cloudinary `casefy/images`), `generate_pdf` (`pdfkit` multi-page PDF -> Cloudinary `casefy/pdfs` signed `private_download_url`), and `generate_ppt` (`pptxgenjs` 16:9 deck -> Cloudinary `casefy/ppts` signed `private_download_url`) over `StdioServerTransport`.
   - `MCPAdapter` caches toolsets via `ensureToolsetsLoaded()` and resolves both dev (`.ts` via `tsx`) and production (`.js` via `node`).
   - `chatNode` wraps `getMcpToolsByNames()` in `try/catch` so chat gracefully falls back if MCP is unavailable, and `chat.controller.ts` emits live `type: 'status'` SSE events (`Searching the web...`, `Checking live weather...`, `Generating image...`, `Generating PDF...`, `Generating presentation...`).
   - Frontend (`AIChatbot.tsx`, `MarkdownRenderer.tsx`, `Sidebar.tsx`) auto-opens a ChatGPT-style right-side Document Preview split pane for generated PDFs and PPTX decks (1.5x oversampled Office Online embed + expand width toggle), renders responsive Preview / Live Link / Download cards, and auto-hides the sidebar scrollbar until scrolling.
4. **Edit & Regenerate State Rewind ([`chat.controller.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/controllers/chat.controller.ts)):**
   - When `editMessageId` is sent, deletes that message and subsequent messages from Prisma, then rewinds `PostgresSaver` via `RemoveMessage` + `chatGraph.updateState()` before regenerating.

---

## 🗄️ Prisma UI Schema ([`backend/prisma/schema.prisma`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/prisma/schema.prisma))

```prisma
model Conversation {
  id        String    @id @default(uuid())
  title     String    @default("New Chat")
  summary   String?   @db.Text
  isPinned  Boolean   @default(false)
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  messages  Message[]

  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@index([userId])
  @@index([isPinned])
  @@index([updatedAt])
}
```

---

## 🔌 API Endpoints ([`backend/src/routes/chat.routes.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/routes/chat.routes.ts))

All endpoints require JWT session authentication (`withCredentials: true`):

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/chat` | Streams AI response via LangGraph SSE (`PostgresSaver`, `PostgresStore`, MCP tools, token guard, and `editMessageId` rewind). |
| `GET` | `/api/chat/models` | Lists available AI models and their context window / input token limits from `MODEL_REGISTRY`. |
| `GET` | `/api/chat/conversations` | Lists conversations ordered by `isPinned DESC, updatedAt DESC`. |
| `GET` | `/api/chat/conversations/:id` | Fetches a conversation and its chronological messages. |
| `PATCH` | `/api/chat/conversations/:id` | Renames a conversation title. |
| `PATCH` | `/api/chat/conversations/:id/pin` | Pins or unpins a conversation. |
| `DELETE` | `/api/chat/conversations/:id` | Deletes a conversation and cascades to its messages. |
| `GET` | `/api/integrations` | Lists connected user integrations (`provider`, `email`, timestamps). |
| `GET` | `/api/integrations/google/connect` | Generates signed Google OAuth 2.0 consent URL (`gmail.readonly`, `gmail.send`). |
| `GET` | `/api/integrations/google/callback` | Verifies HMAC `state`, exchanges OAuth code, encrypts & stores tokens in `UserIntegration`. |
| `DELETE` | `/api/integrations/:provider` | Disconnects an integration and deletes its stored tokens. |

---

## 📊 Next Upcoming Topics

1. **Human-in-the-Loop (HITL) Approval:**
   - Pause LangGraph execution (`interrupt()`) before side-effect actions (sending emails, posting to Instagram, modifying data) so the user can **Approve**, **Edit**, or **Reject** in the UI before resuming (`Command({ resume })`).
2. **Multi-Agent Supervisor & More Tools:**
   - 📄 **Legal Case RAG Analyzer Agent** (connecting chatbot to CaseFy's uploaded PDFs/chunks)
   - 📧 **Email Agent** (`read_emails`, `send_email` using connected Gmail OAuth + HITL confirmation)
   - 📱 **Social Media Agent** (`post_on_instagram` with HITL confirmation)
3. **Production Hardening:** Input guardrails, structured Zod validation, rate-limit retry mechanisms, and fallback providers.
