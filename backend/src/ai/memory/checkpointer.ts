import { PostgresSaver } from '@langchain/langgraph-checkpoint-postgres';
import pg from 'pg';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured in backend environment.');
}

const pool = new pg.Pool({
  connectionString,
});

/**
 * LangGraph PostgreSQL Checkpointer for thread-scoped Short-Term Memory.
 * Persists graph state per `thread_id` (conversation.id) in Neon PostgreSQL.
 */
export const checkpointer = new PostgresSaver(pool);

let setupPromise: Promise<void> | null = null;

/**
 * Runs `checkpointer.setup()` once to ensure LangGraph's checkpoint tables exist.
 */
export function ensureCheckpointerSetup(): Promise<void> {
  if (!setupPromise) {
    setupPromise = checkpointer.setup().catch((err) => {
      setupPromise = null;
      throw err;
    });
  }
  return setupPromise;
}
