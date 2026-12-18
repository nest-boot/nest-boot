import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";
import { isFunction } from "@nestjs/common/utils/shared.utils.js";

/**
 * @param typeOrFunc Class or lazy type reference.
 * @returns Class reference when the value denotes a class.
 */
export function getClassOrUndefined(typeOrFunc: Abstract<object> | Type) {
  return isConstructor(typeOrFunc)
    ? (typeOrFunc as Type<unknown>)
    : isFunction(typeOrFunc)
      ? (typeOrFunc as () => Type<unknown>)()
      : undefined;
}

/**
 * @param obj Value to inspect.
 * @returns Whether the value can be constructed.
 */
function isConstructor(obj: any) {
  return (
    !!obj.prototype &&
    !!obj.prototype.constructor &&
    !!obj.prototype.constructor.name
  );
}
