import { CLASS_TYPE_METADATA } from "../../graphql.constants.js";

/**
 * @param value Value to process.
 * @returns Whether the value requires an independent copy.
 */
export function isCopiedValue(
  value: unknown,
): value is unknown[] | Record<string, unknown> | Date {
  if (value === null || typeof value !== "object") {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return (
    prototype === Array.prototype ||
    prototype === Object.prototype ||
    prototype === null ||
    prototype === Date.prototype ||
    isGraphQLTypeClass(prototype.constructor)
  );
}

/**
 * Whether the class (or a class it extends) is decorated with `@InputType()`,
 * `@ObjectType()`, `@InterfaceType()` or `@ArgsType()`.
 * @param classRef Class to inspect.
 * @returns Whether the target declares a GraphQL type.
 */
function isGraphQLTypeClass(classRef: unknown): boolean {
  return (
    typeof classRef === "function" &&
    Reflect.getMetadata(CLASS_TYPE_METADATA, classRef) !== undefined
  );
}
