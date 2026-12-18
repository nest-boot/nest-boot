import type { SubscriptionExecutionHooks } from "./interfaces/subscription-execution-hooks.interface.js";

// Each stream has its own context, even when no cost hooks are registered.
// A disconnect can race any asynchronous step of an event.
export const SUBSCRIPTION_EXECUTIONS = new WeakMap<
  object,
  { hooks?: SubscriptionExecutionHooks; cancelled?: boolean }
>();
