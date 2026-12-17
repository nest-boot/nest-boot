import {
  SUBSCRIPTION_EXECUTION_HOOKS,
  type SubscriptionExecutionHooks,
} from "#engine/graphql/subscription-execution-hooks.js";

/**
 * Attaches execution hooks to a subscription during Apollo operation setup.
 * @param context - GraphQL context shared by the events.
 * @param hooks - Callbacks for each event and its prepared fields.
 * @internal
 */
export function setSubscriptionExecutionHooks(
  context: object,
  hooks: SubscriptionExecutionHooks,
): void {
  SUBSCRIPTION_EXECUTION_HOOKS.set(context, hooks);
}
