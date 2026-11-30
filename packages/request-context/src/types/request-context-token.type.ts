import type { InjectionToken } from "@nestjs/common";

/**
 * Nest-compatible token used to store, resolve, or alias a request-context value.
 * @template T - The value associated with the token
 */
export type RequestContextToken<T = unknown> = InjectionToken<T>;
