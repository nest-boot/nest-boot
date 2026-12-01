import type { BridgeKind } from "../types/bridge-kind.type.js";

const CLASS_TYPE_OBJECT = "objectType";

const CLASS_TYPE_INPUT = "inputType";

const CLASS_TYPE_INTERFACE = "interface";

/**
 * Checks whether an explicit GraphQL class type is compatible with the
 * decorator kind being bridged.
 * @param explicitType - Explicit class type metadata on an ancestor.
 * @param kind - Target GraphQL type category.
 * @returns `true` if `kind` may inherit from `explicitType`.
 */
export function isCompatibleExplicitClassType(
  explicitType: string,
  kind: Exclude<BridgeKind, "args">,
): boolean {
  if (kind === "input") {
    return explicitType === CLASS_TYPE_INPUT;
  }
  if (kind === "interface") {
    return explicitType === CLASS_TYPE_INTERFACE;
  }
  return (
    explicitType === CLASS_TYPE_OBJECT || explicitType === CLASS_TYPE_INTERFACE
  );
}
