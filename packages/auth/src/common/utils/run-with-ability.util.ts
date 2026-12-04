import { RequestContext } from "@nest-boot/request-context";

import { AuthAbility } from "../auth.ability.js";

/**
 * Executes a callback inside a {@link RequestContext} bound to an explicit {@link AuthAbility}.
 * Inherits the active `RequestContext` as a child scope when present, or starts a new root
 * `RequestContext` when invoked from background queues, cron jobs, or tests.
 * @param ability - Explicit ability to bind for the duration of the callback.
 * @param callback - Synchronous or asynchronous callback to execute.
 * @returns Promise resolving to the callback's return value.
 */
export async function runWithAbility<T>(
  ability: AuthAbility,
  callback: () => T | Promise<T>,
): Promise<T> {
  return await RequestContext.run(
    (ctx) => {
      ctx.set(AuthAbility, ability);
      return callback();
    },
    RequestContext.isActive() ? undefined : { type: "ability" },
  );
}
