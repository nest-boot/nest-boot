import { bridgedKinds } from "../constants/type.constants.js";
import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import type { BridgeKind } from "../types/bridge-kind.type.js";

/**
 * Checks whether an unannotated ancestor has already been synthetically bridged
 * in a way that satisfies `kind`.
 * @param target - Unannotated ancestor class constructor.
 * @param kind - Target GraphQL type category.
 * @returns `true` if `target` already has a compatible synthetic bridge.
 */
export function hasCompatibleBridge(
  target: AbstractClassConstructor,
  kind: Exclude<BridgeKind, "args">,
): boolean {
  const kinds = bridgedKinds.get(target);
  if (!kinds) {
    return false;
  }
  if (kind === "object") {
    return kinds.has("object") || kinds.has("interface");
  }
  return kinds.has(kind);
}
