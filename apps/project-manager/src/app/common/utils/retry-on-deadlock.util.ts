import { DeadlockException } from '@mikro-orm/core';

/**
 * Retries a complete transaction once when PostgreSQL aborts a deadlock victim.
 * @param write - Starts a new transaction, including any rollback cleanup.
 * @returns The result of the successful attempt.
 */
export async function retryOnDeadlock<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!(error instanceof DeadlockException)) {
      throw error;
    }
    return await write();
  }
}
