interface SerializedRequestLike {
  url?: unknown;
  [key: string]: unknown;
}

/**
 * Strips query string and hash fragments directly from a raw request target.
 * @param rawUrl - Raw request URL string.
 * @returns URL string without query or hash segments.
 */
function stripQueryAndHash(rawUrl: string): string {
  const queryIndex = rawUrl.indexOf("?");
  const hashIndex = rawUrl.indexOf("#");
  const endIndex =
    queryIndex >= 0 && hashIndex >= 0
      ? Math.min(queryIndex, hashIndex)
      : Math.max(queryIndex, hashIndex);

  return endIndex >= 0 ? rawUrl.slice(0, endIndex) : rawUrl;
}

/**
 * Normalizes a serialized HTTP request by stripping query and hash segments
 * from `url` while preserving the received request target and Express-parsed
 * `query` for Pino redaction.
 * @param request - Pre-serialized request object from `pino-std-serializers`.
 * @returns Request object with query-free `url`.
 */
export function serializeRequest<T>(request: T): T {
  if (typeof request !== "object" || request === null) {
    return request;
  }

  const record = request as SerializedRequestLike;
  if (typeof record.url !== "string") {
    return request;
  }

  const url = stripQueryAndHash(record.url);
  if (url === record.url) {
    return request;
  }

  return {
    ...record,
    url,
  } as T;
}
