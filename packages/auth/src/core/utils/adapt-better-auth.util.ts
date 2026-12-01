import type { BetterAuthAdapter } from "../types/better-auth-adapter.type.js";

/**
 * Adapts the untyped Nest injection boundary once, using the factory's upstream types.
 * Domain result normalization and response cookies remain in services and applyAuthResponseCookies.
 * @param auth - Configured Better Auth instance.
 * @returns Better Auth instance viewed through the internal adapter interface.
 * @internal
 */
export function adaptBetterAuth(auth: unknown): BetterAuthAdapter {
  return auth as BetterAuthAdapter;
}
