/** Filter subscription events while forwarding cancellation to the source iterator. */
export async function createAsyncIterator<T>(
  source: Promise<AsyncIterableIterator<T> | Error>,
  filter: (payload: T) => boolean | Promise<boolean>,
): Promise<AsyncIterableIterator<T>> {
  const iterator = await source;
  // Preserve errors returned by Nest exception filters before wrapping the stream.
  if (iterator instanceof Error) throw iterator;
  return {
    async next() {
      for (;;) {
        const event = await iterator.next();
        if (event.done) return event;
        try {
          if (await filter(event.value)) return event;
        } catch {
          // A failed filter skips only this event.
        }
      }
    },
    return: iterator.return?.bind(iterator),
    throw: iterator.throw?.bind(iterator),
    [Symbol.asyncIterator]() {
      return this;
    },
  };
}
