import {
  PRE_AUTHORIZE_METADATA,
  type PreAuthorizeMetadata,
} from "@nest-boot/auth";

import { isMastraToolInstance } from "./is-mastra-tool-instance.util.js";

/**
 * Collects class-level `@PreAuthorize(...)` metadata entries declared on a Mastra primitive
 * (including the original subclass when evaluating a `__fork()` agent clone),
 * rejecting method-level `@PreAuthorize(...)` on `Tool.execute` so execution-shaped predicates
 * are neither silently ignored nor invoked with discovery options in place of tool input.
 * @param effectiveTarget - Unwrapped tool, sub-agent, or workflow object
 * @returns Ordered class-level `@PreAuthorize` metadata requirements
 */
export function getPreAuthorizeRequirements(
  effectiveTarget: object,
): PreAuthorizeMetadata[] {
  const proto = Object.getPrototypeOf(effectiveTarget) as {
    constructor?: unknown;
    execute?: unknown;
  } | null;
  const ctor = proto?.constructor;

  if (isMastraToolInstance(effectiveTarget)) {
    if (
      typeof proto?.execute === "function" &&
      Reflect.getMetadata(PRE_AUTHORIZE_METADATA, proto.execute)
    ) {
      const toolName =
        typeof ctor === "function" && ctor.name ? ctor.name : "AnonymousTool";
      throw new Error(
        `Mastra tool "${toolName}" declares @PreAuthorize(...) on execute(). ` +
          `Decorate the tool class with @PreAuthorize(...) instead, and use authorize() inside execute() for input-dependent checks.`,
      );
    }
  }

  if (typeof ctor !== "function" || ctor === Object) {
    return [];
  }

  return (
    (Reflect.getMetadata(PRE_AUTHORIZE_METADATA, ctor) as
      | PreAuthorizeMetadata[]
      | undefined) ?? []
  );
}
