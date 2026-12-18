import { isUndefined } from "@nestjs/common/utils/shared.utils.js";
import { isEqual } from "es-toolkit";

import type { TypeOptions } from "../../types/type-options.type.js";
import { DefaultValuesConflictError } from "../errors/default-values-conflict.error.js";

/**
 * @param instance Instance supplying the implementation.
 * @param options Configuration for this declaration.
 * @param key Property name.
 * @param typeName Type declaring the field.
 * @returns Effective field default or undefined if none was declared.
 */
export function getDefaultValue(
  instance: object,
  options: TypeOptions,
  key: string,
  typeName: string,
): unknown {
  // Ignore members inherited from "Object.prototype" (e.g., "toString",
  // "constructor") so they are not mistaken for field initializers.
  const initializerValue =
    Object.prototype.hasOwnProperty.call(instance, key) ||
    !(key in Object.prototype)
      ? (instance as Record<string, unknown>)[key]
      : undefined;
  if (isUndefined(options.defaultValue)) {
    // A "null" initializer (e.g., inherited from a base class in which the
    // field is nullable) is not a default of a non-nullable field: graphql-js
    // would no longer require the value and pass "null" to the resolver.
    return initializerValue === null && !options.nullable
      ? undefined
      : initializerValue;
  }
  if (
    !isEqual(options.defaultValue, initializerValue) &&
    !isUndefined(initializerValue)
  ) {
    throw new DefaultValuesConflictError(
      typeName,
      key,
      options.defaultValue,
      initializerValue,
    );
  }
  return options.defaultValue;
}
