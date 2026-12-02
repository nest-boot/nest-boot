/**
 * Prevents unhandled stream `'error'` crashes while keeping `stream.errored` intact for consumers.
 */
export function noopStreamErrorListener(): void {
  // Intentionally empty: prevents unhandled 'error' events while preserving `stream.errored`.
}
