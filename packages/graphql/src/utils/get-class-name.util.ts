import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";
import { isString } from "@nestjs/common/utils/shared.utils.js";

import { getClassOrUndefined } from "./get-class-or-undefined.util.js";

/**
 * @param nameOrType Name or class reference.
 * @returns Name of the referenced class.
 */
export function getClassName(nameOrType: string | Abstract<object> | Type) {
  if (isString(nameOrType)) {
    return nameOrType;
  }
  const classOrUndefined = getClassOrUndefined(nameOrType);
  return classOrUndefined?.name;
}
