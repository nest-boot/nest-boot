import { EXECUTIONS } from "../execution-hooks.js";
import type { ExecutionHooks } from "../interfaces/execution-hooks.interface.js";

/**
 * Attaches execution hooks during Yoga operation setup.
 * @param context - GraphQL context shared by the events.
 * @param hooks - Callbacks for each event and its prepared fields.
 * @internal
 */
export function setExecutionHooks(
  context: object,
  hooks: ExecutionHooks,
): void {
  EXECUTIONS.set(context, { ...EXECUTIONS.get(context), hooks });
}
