import { Annotation, MessagesAnnotation } from '@langchain/langgraph';

/**
 * Extended LangGraph State combining:
 * - `messages`: Short-term thread history (managed by MessagesAnnotation + PostgresSaver)
 * - `longTermMemories`: Cross-conversation user facts loaded from PostgresStore
 */
export const ChatStateAnnotation = Annotation.Root({
  ...MessagesAnnotation.spec,
  longTermMemories: Annotation<string[]>({
    reducer: (_prev, next) => next,
    default: () => [],
  }),
});

export type ChatState = typeof ChatStateAnnotation.State;
