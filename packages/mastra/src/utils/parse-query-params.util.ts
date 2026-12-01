import type { Request } from "express";

const DANGEROUS_QUERY_KEYS = new Set(["__proto__", "prototype", "constructor"]);

/**
 * Normalizes Express query values to strings or string arrays while filtering unsafe
 * keys and preserving route `pathParams` precedence when `@mastra/nestjs` merges parameters.
 * @param query - Express request query object
 * @param pathParams - Matched route path parameters
 * @returns Sanitized query parameter record
 */
export function parseQueryParams(
  query: Request["query"],
  pathParams?: Record<string, string>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(query)) {
    if (
      key === "requestContext" ||
      DANGEROUS_QUERY_KEYS.has(key) ||
      (pathParams && Object.hasOwn(pathParams, key))
    ) {
      continue;
    }
    result[key] = value;
  }

  return result;
}
