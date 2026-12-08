# CaseFy.ai — Legal AI Platform & LangGraph Chatbot

CaseFy.ai is a full-stack Legal AI & Conversational Assistant platform built with **Next.js (App Router)**, **Express + TypeScript**, **Neon PostgreSQL (Prisma)**, and **LangGraph.js** powered by **Groq (`openai/gpt-oss-120b`)**.

---

## 🏗️ Tech Stack

- **Frontend:** Next.js (App Router), React, Tailwind CSS, Shadcn UI, `react-markdown` + `remark-gfm`
- **Backend:** Node.js, Express, TypeScript (ESM)
- **AI Orchestration:** [LangGraph.js](https://langchain-ai.github.io/langgraphjs/) (`@langchain/langgraph`, `@langchain/core`, `@langchain/groq`)
- **LLM Inference:** Groq Cloud (`openai/gpt-oss-120b`, real-time SSE streaming)
- **Database & ORM:** Neon PostgreSQL + Prisma ORM

---

## 📁 Project Structure

```text
CaseFy.ai/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma              # User, Case, File, FileChunk, Conversation, Message
│   └── src/
│       ├── ai/                        # LangGraph AI Workflow
│       │   ├── llm.ts                 # ChatGroq instance (openai/gpt-oss-120b)
│       │   ├── nodes/
│       │   │   └── chat.node.ts       # Invokes LLM with CASEFY_SYSTEM_PROMPT + state.messages
│       │   └── graph.ts               # StateGraph(MessagesAnnotation): START -> chat -> END
│       ├── controllers/
│       │   └── chat.controller.ts     # Auth, Prisma UI persistence, LangGraph SSE streaming
│       ├── routes/
│       │   └── chat.routes.ts         # /api/chat & /api/chat/conversations endpoints
│       ├── utils/
│       │   ├── ai.ts                  # CASEFY_SYSTEM_PROMPT & OpenAI/Groq helper
│       │   └── memory.ts              # Title generation & summary utilities
│       └── lib/
│           └── prisma.ts              # Prisma client
└── frontend/
    ├── app/
    │   └── chatbot/
    │       ├── page.tsx               # New chat view (/chatbot)
    │       └── [id]/page.tsx          # Dynamic conversation view (/chatbot/[id])
    ├── components/
    │   ├── AIChatbot.tsx              # Real-time SSE chat UI, skeletons, history sheet
    │   └── Sidebar.tsx                # Collapsible sidebar with persistent history dropdown
    └── context/
        └── AppContext.tsx             # In-memory conversation cache across tab navigation
```

---

## 🔀 Current LangGraph Chatbot Workflow

Right now, the chatbot runs a minimal, clean **LangGraph `StateGraph`** (without graph memory/checkpointer yet — next step is adding `PostgresSaver` short-term memory and long-term user memory):

```mermaid
flowchart LR
    A(["START"]) --> B["chatNode (ChatGroq: openai/gpt-oss-120b)"]
    B --> C(["END"])
```

### How It Works End-to-End

1. **LLM Setup ([`backend/src/ai/llm.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/llm.ts)):**
   - Initializes `ChatGroq` with `openai/gpt-oss-120b`, `temperature: 0.7`, `maxTokens: 2048`, and `streaming: true`.
2. **Chat Node ([`backend/src/ai/nodes/chat.node.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/nodes/chat.node.ts)):**
   - Prepends `SystemMessage(CASEFY_SYSTEM_PROMPT)` before `...state.messages`, calls `llm.invoke(...)`, and returns `{ messages: [response] }`.
3. **Graph Compilation ([`backend/src/ai/graph.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/ai/graph.ts)):**
   - Wires `START -> chat -> END` using `StateGraph(MessagesAnnotation)` and exports `chatGraph`.
4. **SSE Streaming Controller ([`backend/src/controllers/chat.controller.ts`](file:///Users/navneetkushwaha/Developers/CaseFy.ai/backend/src/controllers/chat.controller.ts)):**
   - Creates or loads the `Conversation` in Neon PostgreSQL via Prisma and saves the user's message.
   - Calls `chatGraph.stream({ messages: [new HumanMessage(prompt.trim())] }, { streamMode: 'messages' })` and streams each token chunk (`data: {"content": ...}`) over Server-Sent Events (SSE) to the frontend.
   - Saves the completed assistant response to PostgreSQL (`Message` table) for sidebar history and `/chatbot/[id]` reloading.

---

## 🔌 Chatbot API Endpoints (`/api/chat`)

All endpoints are protected by `isAuthenticated`:

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/chat` | Streams AI response via LangGraph SSE and persists messages to PostgreSQL. |
| `GET` | `/api/chat/conversations` | Lists authenticated user's conversations (`updatedAt DESC`). |
| `GET` | `/api/chat/conversations/:id` | Fetches a conversation and its chronological messages. |
| `PATCH` | `/api/chat/conversations/:id` | Renames a conversation title. |
| `DELETE` | `/api/chat/conversations/:id` | Deletes a conversation and cascades to its messages. |

---

## 🚀 Running Locally

### Backend
```bash
cd backend
npm install
npx prisma generate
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
- **Short-Term Memory in LangGraph:** Add `@langchain/langgraph-checkpoint-postgres` (`PostgresSaver`) with `thread_id` + sliding window / summary node.
- **Long-Term Memory:** Persist user facts and preferences across all conversations (`userId`).
- **Context Window & Token Guards:** Token counting and automatic truncation/compaction for `openai/gpt-oss-120b`.
- **AI Agents & Tools:** Attach `ToolNode` and ReAct agent loops (Web Search, PPT generation, Case RAG tools).

For detailed chatbot architecture notes, see [chatbot.md](file:///Users/navneetkushwaha/Developers/CaseFy.ai/chatbot.md).

