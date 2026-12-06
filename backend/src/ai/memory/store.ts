import { PostgresStore } from '@langchain/langgraph-checkpoint-postgres/store';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured in backend environment.');
}

/**
 * LangGraph PostgreSQL Store for cross-conversation Long-Term Memory.
 * Stores persistent user facts/preferences namespaced by `["memories", userId]`.
 */
export const store = PostgresStore.fromConnString(connectionString);

let storeSetupPromise: Promise<void> | null = null;

/**
 * Runs `store.setup()` once to ensure LangGraph's store tables exist in Neon PostgreSQL.
 */
export function ensureStoreSetup(): Promise<void> {
  if (!storeSetupPromise) {
    storeSetupPromise = store.setup().catch((err) => {
      storeSetupPromise = null;
      throw err;
    });
  }
  return storeSetupPromise;
}
