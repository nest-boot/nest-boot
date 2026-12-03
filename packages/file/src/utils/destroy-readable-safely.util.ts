import { Readable } from "node:stream";

/**
 * Destroys a Readable stream with an error while guaranteeing at least one `'error'` listener
 * is attached so Node.js never terminates with an unhandled `'error'` event.
 * @param stream - Readable stream to destroy.
 * @param error - Abort error to pass to `destroy`.
 */
export function destroyReadableSafely(stream: Readable, error: Error): void {
  if (stream.listenerCount("error") === 0) {
    stream.on("error", () => undefined);
  }
  if (!stream.destroyed) {
    stream.destroy(error);
  }
}
