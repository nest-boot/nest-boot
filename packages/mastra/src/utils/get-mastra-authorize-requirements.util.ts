import { PRE_AUTHORIZE_METADATA } from "@nest-boot/auth";

import { MASTRA_AUTHORIZE_METADATA } from "../constants/mastra-authorize.constants.js";
import type { MastraAuthorizeMetadata } from "../types/mastra-authorize-metadata.type.js";
import { isMastraToolInstance } from "./is-mastra-tool-instance.util.js";

/**
 * Collects class-level `@MastraAuthorize(...)` metadata entries declared on a Mastra primitive
 * (including the original subclass when evaluating a `__fork()` agent clone),
 * rejecting method-level `@PreAuthorize(...)` on `Tool.execute` so execution-shaped predicates
 * are neither silently ignored nor invoked with discovery options in place of tool input.
 * @param effectiveTarget - Unwrapped tool, sub-agent, or workflow object
 * @returns Ordered class-level `@MastraAuthorize` metadata requirements
 */
export function getMastraAuthorizeRequirements(
  effectiveTarget: object,
): MastraAuthorizeMetadata[] {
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
          `Decorate the tool class with @MastraAuthorize(...) instead, and use authorize() inside execute() for input-dependent checks.`,
      );
    }
  }

  if (typeof ctor !== "function" || ctor === Object) {
    return [];
  }

  return (
    (Reflect.getMetadata(MASTRA_AUTHORIZE_METADATA, ctor) as
      | MastraAuthorizeMetadata[]
      | undefined) ?? []
  );
}
