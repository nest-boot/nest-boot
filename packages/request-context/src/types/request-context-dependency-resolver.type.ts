import type { RequestContextToken } from "./request-context-token.type.js";

/** Resolves a dependency that is not stored directly in the context. */
export type RequestContextDependencyResolver = (
  token: RequestContextToken,
) => unknown;
