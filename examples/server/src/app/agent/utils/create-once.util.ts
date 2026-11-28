import { RequestContext } from '@nest-boot/request-context';

/**
 * Shares a write across duplicate tool calls in the same request.
 * @param key - Request context slot reserved for this tool.
 * @param create - The operation that writes the resource.
 * @returns The result of the write.
 */
export async function createOnce<T>(key: symbol, create: () => Promise<T>) {
  const existing = RequestContext.get<Promise<T>>(key);
  if (existing !== undefined) {
    return await existing;
  }

  const creation = create();
  RequestContext.set(key, creation);
  try {
    return await creation;
  } catch (error) {
    RequestContext.set(key, undefined);
    throw error;
  }
}
