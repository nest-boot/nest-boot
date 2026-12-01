import {
  OPTIONAL_DEPS_METADATA,
  PARAMTYPES_METADATA,
  SELF_DECLARED_DEPS_METADATA,
} from "@nestjs/common/constants.js";

/**
 * Returns the nearest constructor-declaring class in `type`'s prototype chain,
 * matching NestJS `Injector.getConstructorOwner` for `@Optional()` parameter flags.
 * @param type - Resolver constructor to inspect.
 * @returns Class owning the effective constructor metadata.
 */
export function getConstructorOwner(
  type: new (...args: unknown[]) => object,
): object {
  let current: unknown = type;
  while (typeof current === "function" && current !== Function.prototype) {
    if (
      Reflect.hasOwnMetadata(PARAMTYPES_METADATA, current) ||
      Reflect.hasOwnMetadata(OPTIONAL_DEPS_METADATA, current) ||
      Reflect.hasOwnMetadata(SELF_DECLARED_DEPS_METADATA, current)
    ) {
      return current;
    }
    current = Object.getPrototypeOf(current);
  }
  return type;
}
