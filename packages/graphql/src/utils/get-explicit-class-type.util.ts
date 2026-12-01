import { bridgedKinds } from "../constants/type.constants.js";
import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";

const CLASS_TYPE_METADATA_KEY = "graphql:class_type";

/**
 * Returns the explicit GraphQL class type declared directly on `target`
 * (ignoring classes that were only registered synthetically as mixin bridges).
 * @param target - Class constructor to inspect.
 * @returns Explicit Nest GraphQL class type string, or `undefined` if unannotated.
 */
export function getExplicitClassType(
  target: AbstractClassConstructor,
): string | undefined {
  if (bridgedKinds.has(target)) {
    return undefined;
  }
  const metadata: unknown = Reflect.getOwnMetadata(
    CLASS_TYPE_METADATA_KEY,
    target,
  );
  return typeof metadata === "string" ? metadata : undefined;
}
