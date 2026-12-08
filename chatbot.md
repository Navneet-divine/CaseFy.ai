# Production-Ready AI Chatbot Architecture

Welcome to the development log and architecture guide for the **AI Chatbot** in CaseFy.ai. This document tracks our progression from a simple LLM prompt-response cycle to a full autonomous multi-tool agent with **LangGraph** orchestration, Short-Term Memory, and Long-Term Memory.

---

## 🗺️ Progressive Learning Roadmap

| Status | Topic | Description |
| :---: | :--- | :--- |
| ✅ | **1. LLM Responses & Real-Time Streaming** | Base Prompt $\rightarrow$ Response, real-time SSE token streaming, ChatGPT-grade Markdown (tables, copyable code blocks), clean MVC controller & routes, custom Casefy AI identity. |
| ✅ | **2. LangGraph Minimal Workflow (`START -> chatNode -> END`)** | Migrated chat execution to `@langchain/langgraph`, `@langchain/core`, and `@langchain/groq` (`ChatGroq`) with `streamMode: 'messages'`. |
| ✅ | **3. PostgreSQL Session Persistence & History** | Storing conversations and messages in Neon PostgreSQL via Prisma. Full CRUD (list, fetch, rename, delete) and clean dynamic routes (`/chatbot/[id]`). |
| ✅ | **4. In-Memory Client Caching & UX State** | React `AppContext` caching for zero-network tab switching, skeleton loaders, and collapsible sidebar state persistence via `localStorage`. |
| ✅ | **5. LangGraph Short-Term & Long-Term Memory** | **Short-Term:** `PostgresSaver` checkpointer (`thread_id = conversation.id`). **Long-Term:** `PostgresStore` (`["memories", userId]`) with `loadMemoryNode` $\rightarrow$ `chatNode` $\rightarrow$ `saveMemoryNode`. |
| ✅ | **6. Context Window Boundaries & Token Exceed Limits** | Multi-model `MODEL_REGISTRY`, `js-tiktoken` token counting, automatic message trimming (`trimMessagesToBudget`), single-prompt overflow guard, and `429`/`413` rate-limit handling. |
| ⏳ | **7. Real-Time Tools & Agentic ReAct Loop** | `ToolNode` + conditional edges for Web Search, PPT generation, Image generation, and Case RAG tools. |
| ⏳ | **8. Production Hardening** | Input guardrails, Zod schema validation, rate-limit retries, and fallback handling. |

---

## ⚡ Tech Stack & Architecture

- **LLM Provider:** [Groq Cloud](https://console.groq.com/) (Free Tier, ultra-fast inference).
- **Selectable Models ([`backend/src/ai/models.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/models.ts)):** `openai/gpt-oss-120b` (default), `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` (via `@langchain/groq` `ChatGroq`).
- **AI Orchestration:** [LangGraph.js](https://langchain-ai.github.io/langgraphjs/) (`@langchain/langgraph`, `@langchain/langgraph-checkpoint-postgres`).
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
  │   ├── memory/
  │   │   ├── checkpointer.ts        # Short-Term Memory: PostgresSaver (`thread_id`)
  │   │   └── store.ts               # Long-Term Memory: PostgresStore (`["memories", userId]`)
  │   ├── nodes/
  │   │   ├── loadMemory.node.ts     # Loads user facts from PostgresStore
  │   │   ├── chat.node.ts           # Trims history to model budget + invokes selected ChatGroq
  │   │   └── saveMemory.node.ts     # Extracts & saves new user facts via extractorLlm
  │   └── utils/
  │       └── tokens.ts              # `countTextTokens()`, `trimMessagesToBudget()`
  ├── controllers/
  │   └── chat.controller.ts         # Auth, overflow guard, Prisma UI, LangGraph SSE streaming
  ├── routes/
  │   └── chat.routes.ts             # Mounted at `/api/chat` (protected by `isAuthenticated`)
  ├── utils/
  │   └── ai.ts                      # `CASEFY_SYSTEM_PROMPT`
  └── lib/
      └── prisma.ts                  # Prisma client
  ```
- **Frontend Stack:**
  - Next.js (App Router), React, Tailwind CSS.
  - Route Architecture: [`frontend/app/chatbot/page.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/app/chatbot/page.tsx) and [`frontend/app/chatbot/[id]/page.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/app/chatbot/[id]/page.tsx).
  - Global In-Memory Cache: [`frontend/context/AppContext.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/context/AppContext.tsx) (prevents repeated fetches on tab switches).
  - Markdown Engine: `react-markdown` + `remark-gfm` with custom `CodeBlock` component (dark theme + one-click copy).
  - Navigation: Shadcn collapsible sidebar ([`frontend/components/Sidebar.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/components/Sidebar.tsx)) with persistent history dropdown.

---

## 🔀 LangGraph Workflow & Dual Memory Architecture

We use **LangGraph `StateGraph`** with two complementary PostgreSQL persistence layers:

| Memory Type | LangGraph Mechanism | Scope | What It Remembers |
| :--- | :--- | :--- | :--- |
| **Short-Term Memory** | `PostgresSaver` (`checkpointer`) | Single Conversation (`thread_id = conversation.id`) | All messages (`HumanMessage`, `AIMessage`) inside the current chat thread. |
| **Long-Term Memory** | `PostgresStore` (`store`) | All Conversations (`namespace = ["memories", userId]`) | Durable user facts & preferences (name, profession, tech stack, goals) across every chat. |

### Workflow Execution Lifecycle

```mermaid
flowchart TD
    A(["START (HumanMessage + thread_id + user_id)"]) --> B["PostgresSaver loads thread messages"]
    B --> C["loadMemoryNode: store.search(['memories', userId])"]
    C --> D["chatNode: SystemPrompt + Long-Term Facts + Short-Term Messages"]
    D --> E["Stream tokens to Frontend SSE (filter: langgraph_node === 'chatNode')"]
    D --> F["saveMemoryNode: extractorLlm extracts new durable facts"]
    F --> G["store.put(['memories', userId], sha256Key, { fact })"]
    G --> H(["PostgresSaver saves updated thread state -> END"])
```

---

### Key Implementation Details

#### 1. Extended Graph State ([`backend/src/ai/state.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/state.ts))
Combines LangGraph's built-in `MessagesAnnotation` (which automatically appends new turns) with `longTermMemories: string[]` loaded per turn:

```typescript
export const ChatStateAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
  longTermMemories: Annotation<string[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
});
```

#### 2. Multi-Model Registry & Token Guard ([`models.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/models.ts) & [`tokens.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/utils/tokens.ts))
- **`MODEL_REGISTRY`:** Central configuration defining each model's `contextWindow` (`131_072`), safe `maxInputTokens` (`5_500` to stay under Groq Free Tier `8,000` TPM), `maxOutputTokens` (`2_048`), and `tokenizer` (`o200k_base` / `cl100k_base`).
- **`trimMessagesToBudget()`:** Uses `js-tiktoken` to count `SystemMessage` tokens first, then packs thread history **newest $\rightarrow$ oldest** inside the selected model's `maxInputTokens`.
- **Single-Prompt Overflow Guard:** In [`chat.controller.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/controllers/chat.controller.ts), prompts exceeding `85%` of `maxInputTokens` are rejected cleanly with `400` before calling Groq, and `404` / `413` / `429` provider errors are mapped to friendly messages.

#### 3. Graph Nodes
- **[`loadMemoryNode`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/nodes/loadMemory.node.ts):** Queries `config.store.search(['memories', userId], { limit: 25 })` and populates `state.longTermMemories`.
- **[`chatNode`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/nodes/chat.node.ts):** Resolves `model_id` from `config.configurable`, appends `[LONG-TERM USER MEMORY]` to `CASEFY_SYSTEM_PROMPT`, trims `state.messages` via `trimMessagesToBudget()`, and invokes `getChatModel(modelConfig)`.
- **[`saveMemoryNode`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/nodes/saveMemory.node.ts):** Compares the latest `HumanMessage` against `state.longTermMemories` via `extractorLlm` ([`llm.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/llm.ts)) to extract up to 5 **new** durable facts as a JSON array and persists them with `store.put(...)`.

#### 4. SSE Streaming & Node Filtering ([`backend/src/controllers/chat.controller.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/controllers/chat.controller.ts))
Because `saveMemoryNode` also calls an LLM inside the graph, the controller ensures both `ensureCheckpointerSetup()` and `ensureStoreSetup()` have completed, passes `thread_id`, `user_id`, and `model_id` in `configurable`, and filters streamed chunks to `chatNode` only:

```typescript
await Promise.all([ensureCheckpointerSetup(), ensureStoreSetup()]);

const eventStream = await chatGraph.stream(
  { messages: [new HumanMessage(prompt.trim())] },
  {
    configurable: { thread_id: conversation.id, user_id: userId, model_id: modelConfig.id },
    streamMode: 'messages',
  }
);

for await (const [messageChunk, metadata] of eventStream) {
  if (metadata?.langgraph_node !== 'chatNode') continue;
  const delta = typeof messageChunk.content === 'string' ? messageChunk.content : '';
  if (delta) {
    fullAssistantResponse += delta;
    res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
  }
}
```

---

## 🗄️ Prisma UI Schema ([`backend/prisma/schema.prisma`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/prisma/schema.prisma))

Alongside LangGraph's `checkpoints` and `store` tables, Prisma manages the user-facing `Conversation` and `Message` tables (decoupled from Legal Cases) for sidebar history, titles, and `/chatbot/[id]` reloading:

```prisma
model Conversation {
  id        String    @id @default(uuid())
  title     String    @default("New Chat")
  summary   String?   @db.Text
  userId    String
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  messages  Message[]

  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@index([userId])
  @@index([updatedAt])
}

model Message {
  id             String       @id @default(uuid())
  role           String       // "user" | "assistant" | "system"
  content        String       @db.Text
  conversationId String
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)

  createdAt      DateTime     @default(now())

  @@index([conversationId])
}
```

---

## 🔌 API Endpoints ([`backend/src/routes/chat.routes.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/routes/chat.routes.ts))

All endpoints require JWT session authentication (`withCredentials: true`):

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/chat` | Streams AI response via LangGraph SSE (`PostgresSaver` + `PostgresStore`, per-model token guard) and persists UI messages to PostgreSQL. |
| `GET` | `/api/chat/models` | Lists available AI models and their context window / input token limits from `MODEL_REGISTRY`. |
| `GET` | `/api/chat/conversations` | List all conversations for the authenticated user, ordered by `updatedAt DESC`. |
| `GET` | `/api/chat/conversations/:id` | Fetch a single conversation along with its chronological messages. |
| `PATCH` | `/api/chat/conversations/:id` | Rename a conversation title. |
| `DELETE` | `/api/chat/conversations/:id` | Delete a conversation and cascade delete its messages. |

---

## 💻 Frontend UX & Caching Architecture

1. **In-Memory Caching Across Sidebar Tabs ([`AppContext.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/context/AppContext.tsx)):**
   - Conversation history is fetched once and cached in React state so switching between Dashboard, AI Chatbot, Upload Case, and Evidence triggers **0** extra network requests.
   - Sending a message or deleting a chat dispatches a `chat-updated` event to refresh the cache.
2. **URL Dynamic Routing:**
   - Clean routes (`/chatbot/[id]`) with skeleton loaders ([`AIChatbot.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/components/AIChatbot.tsx)) while hydrating on hard refresh.
3. **Sidebar History Controls & UX ([`Sidebar.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/components/Sidebar.tsx)):**
   - The History dropdown's open/closed state is stored in `AppContext` + `localStorage` (`casefy_sidebar_history_open`) so it never pops open unexpectedly during navigation.
   - Always-visible three-dot (`MoreHorizontal`) shadcn `DropdownMenu` on each history item for **Rename** (shadcn `Dialog`) and **Delete**, plus auto-sliding full-title reveal on hover (`SlidingTitle`).
4. **Model Selector, Token Counter & Message Copy ([`AIChatbot.tsx`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/frontend/components/AIChatbot.tsx)):**
   - Shadcn `Select` model dropdown inside the chat input bar synced with `GET /api/chat/models`, live `~tokens / maxPromptTokens` indicator in the footer, and hover **Copy** buttons on both user and assistant bubbles.

---

## 📊 Next Upcoming Topics

1. **Autonomous Tool Calling (`ToolNode` & ReAct Loop):**
   - 🔍 **Real-Time Web Search Tool**
   - 📊 **PowerPoint Presentation Generator Tool**
   - 🎨 **Image Generation Tool**
2. **Production Hardening:** Zod validation, rate-limit retry mechanisms, and fallback providers.
