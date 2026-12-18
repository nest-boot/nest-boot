/**
 * Filter subscription events while forwarding cancellation to the source iterator.
 * @param source Subscription event source.
 * @param filter Predicate that selects events for this subscriber.
 * @returns Filtered iterator that closes the underlying source.
 */
export async function createAsyncIterator<T>(
  source: Promise<AsyncIterable<T> | Error>,
  filter?: (payload: T) => boolean | Promise<boolean>,
): Promise<AsyncIterableIterator<T>> {
  const iterable = await source;
  // Preserve errors returned by Nest exception filters before wrapping the stream.
  if (iterable instanceof Error) {
    throw iterable;
  }
  const iterator = iterable[Symbol.asyncIterator]();
  let closed = false;
  return {
    async next() {
      while (!closed) {
        const event = await iterator.next();
        if (event.done || closed) {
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
    async return() {
      closed = true;
      return await (iterator.return?.() ?? { done: true, value: undefined });
    },
    throw: iterator.throw?.bind(iterator),
    [Symbol.asyncIterator](this: AsyncIterableIterator<T>) {
      return this;
    },
  };
}
