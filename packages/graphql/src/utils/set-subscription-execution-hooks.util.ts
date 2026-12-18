import type { SubscriptionExecutionHooks } from "../interfaces/subscription-execution-hooks.interface.js";
import { SUBSCRIPTION_EXECUTIONS } from "../subscription-execution-hooks.js";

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
  SUBSCRIPTION_EXECUTIONS.set(context, { hooks });
}
