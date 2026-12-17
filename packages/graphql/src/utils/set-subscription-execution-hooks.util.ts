import { SUBSCRIPTION_EXECUTION_HOOKS } from "../graphql.constants.js";
import type { SubscriptionExecutionHooks } from "../interfaces/subscription-execution-hooks.interface.js";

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
