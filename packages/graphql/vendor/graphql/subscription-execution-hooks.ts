import type { GraphQLResolveInfo } from "graphql";

/** Execution hooks for subscription events, which run outside Apollo's field lifecycle. */
export interface SubscriptionExecutionHooks {
  /** Called after filtering and before executing the event's root field. */
  onEvent(): Promise<void>;
  /** Called when a transform replaces a field's arguments, before its resolver runs. */
  onArgsPrepared(
    info: GraphQLResolveInfo,
    original: Record<string, unknown>,
    prepared: Record<string, unknown>,
  ): Promise<void>;
  /** Returns the extensions for the event just executed. */
  extensions(): Record<string, unknown>;
}

// graphql-js executes subscription events outside Apollo's field hooks.
export const SUBSCRIPTION_EXECUTION_HOOKS = new WeakMap<
  object,
  SubscriptionExecutionHooks
>();
