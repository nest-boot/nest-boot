/** A string mount resolved after the host configures its global prefix. */
export interface DeferredMiddlewarePath {
  /** @returns The path relative to the Nest global prefix. */
  resolvePath(): string;
}
