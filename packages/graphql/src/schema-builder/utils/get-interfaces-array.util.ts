import type { Abstract } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";

import type { ObjectTypeMetadata } from "../interfaces/object-type-metadata.interface.js";

/**
 * @param fn Function to inspect.
 * @returns Whether the function is an ES class.
 */
function isNativeClass(fn: Abstract<object>) {
  return (
    typeof fn === "function" &&
    /^class\s/.test(Function.prototype.toString.call(fn))
  );
}

/**
 * @param interfaces Interface declarations or a lazy reference.
 * @returns Resolved interface list.
 */
export function getInterfacesArray(
  interfaces: ObjectTypeMetadata["interfaces"],
): Abstract<object>[] {
  if (!interfaces) {
    return [];
  }
  if (Array.isArray(interfaces)) {
    return interfaces;
  }
  if (isFunction(interfaces) && !isNativeClass(interfaces)) {
    interfaces = (interfaces as () => Abstract<object> | Abstract<object>[])();
  }
  return interfaces
    ? Array.isArray(interfaces)
      ? interfaces
      : [interfaces]
    : [];
}
