import { Logger } from "@nestjs/common";

import { EXECUTIONS } from "../execution-hooks.js";

/**
 * Filter subscription events while forwarding cancellation to the source iterator.
 * @param source Subscription event source.
 * @param filter Predicate that selects events for this subscriber.
 * @param context Subscription context for cancellation during source setup.
 * @returns Filtered iterator that closes the underlying source.
 */
export async function createAsyncIterator<T>(
  source: Promise<AsyncIterable<T> | Error>,
  filter?: (payload: T) => boolean | Promise<boolean>,
  context?: object,
): Promise<AsyncIterableIterator<T>> {
  const iterable = await source;
  // Preserve errors returned by Nest exception filters before wrapping the stream.
  if (iterable instanceof Error) {
    throw iterable;
  }
  const iterator = iterable[Symbol.asyncIterator]();
  let closed = false;
  const close = async () => {
    if (!closed) {
      closed = true;
      try {
        await iterator.return?.();
      } catch (error) {
        Logger.error(
          `Failed to close subscription: ${String(error)}`,
          "GraphQL",
        );
      }
    }
    return { done: true as const, value: undefined };
  };
  const execution = context && EXECUTIONS.get(context);
  if (execution) {
    execution.close = close;
    if (execution.cancelled) {
      await close();
    }
  }
  return {
    async next() {
      while (!closed) {
        const event = await iterator.next();
        if (event.done || closed) {
          closed = true;
          break;
        }
        if (!filter) {
          return event;
        }
        try {
          if ((await filter(event.value)) && !closed) {
            return event;
          }
        } catch {
          // A failed filter skips only this event.
        }
      }
      return { done: true, value: undefined };
    },
    return: close,
    throw: iterator.throw?.bind(iterator),
    [Symbol.asyncIterator](this: AsyncIterableIterator<T>) {
      return this;
    },
  };
}
