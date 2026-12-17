import type { GraphQLResolveInfo } from "graphql";

/** Execution hooks for subscription events, which run outside Apollo's field lifecycle. */
export interface SubscriptionExecutionHooks {
  /** Called after filtering and before executing the event's root field. */
  onEvent(info: GraphQLResolveInfo): Promise<void>;
  /** Return false to skip work that outlived its event. */
  onArgsPrepared(
    info: GraphQLResolveInfo,
    original: Record<string, unknown>,
    prepared: Record<string, unknown>,
  ): Promise<boolean>;
  /** Finalize this event and return its result extensions. */
  onEventEnd(): Promise<Record<string, unknown>>;
}

// graphql-js executes subscription events outside Apollo's field hooks.
export const SUBSCRIPTION_EXECUTION_HOOKS = new WeakMap<
  object,
  SubscriptionExecutionHooks
>();
