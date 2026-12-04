/**
 * Returns a rejected Promise for async methods or rethrows synchronously for sync methods.
 * @param isAsync - Whether the wrapped method returns a Promise.
 * @param error - Failure thrown during synchronous authorization.
 * @returns Rejected Promise when `isAsync` is true; otherwise throws synchronously.
 */
export function rejectOrThrow(
  isAsync: boolean,
  error: unknown,
): Promise<never> {
  if (isAsync) {
    return Promise.reject(
      error instanceof Error ? error : new Error(String(error)),
    );
  }
  throw error;
}
