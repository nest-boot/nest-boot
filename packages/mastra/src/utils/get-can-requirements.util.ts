import { CAN_METADATA } from "@nest-boot/auth";

import type { CanMetadataEntry } from "../interfaces/can-metadata-entry.interface.js";
import { isMastraToolInstance } from "./is-mastra-tool-instance.util.js";

/**
 * Collects class-level `@Can(...)` metadata entries declared on a Mastra primitive
 * (including the original subclass when evaluating a `__fork()` agent clone),
 * rejecting method-level `@Can(...)` on `Tool.execute` so execution-shaped callbacks
 * are neither silently ignored nor invoked with discovery options in place of tool input.
 * @param effectiveTarget - Unwrapped tool, sub-agent, or workflow object
 * @returns Ordered class-level `@Can` metadata requirements
 */
export function getCanRequirements(
  effectiveTarget: object,
): CanMetadataEntry[] {
  const proto = Object.getPrototypeOf(effectiveTarget) as {
    constructor?: unknown;
    execute?: unknown;
  } | null;
  const ctor = proto?.constructor;

  if (isMastraToolInstance(effectiveTarget)) {
    if (
      typeof proto?.execute === "function" &&
      Reflect.getMetadata(CAN_METADATA, proto.execute)
    ) {
      const toolName =
        typeof ctor === "function" && ctor.name ? ctor.name : "AnonymousTool";
      throw new Error(
        `Mastra tool "${toolName}" declares @Can(...) on execute(). ` +
          `Decorate the tool class with @Can(...) instead, and use authorize() inside execute() for input-dependent checks.`,
      );
    }
  }

  if (typeof ctor !== "function" || ctor === Object) {
    return [];
  }

  return (
    (Reflect.getMetadata(CAN_METADATA, ctor) as
      | CanMetadataEntry[]
      | undefined) ?? []
  );
}
