import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";

import { UndefinedResolverTypeError } from "../schema-builder/errors/undefined-resolver-type.error.js";
import type { ResolverTypeFn } from "../types/resolver-type-fn.type.js";

/**
 * @param nameOrType Name or class reference.
 * @param target Class or prototype declaring the member.
 * @returns Lazy reference to the resolver’s parent type.
 */
export function getResolverTypeFn(
  nameOrType: Abstract<object> | undefined,
  target: Abstract<object>,
) {
  return nameOrType
    ? nameOrType.prototype
      ? () => nameOrType as Type<unknown>
      : (nameOrType as ResolverTypeFn)
    : () => {
        throw new UndefinedResolverTypeError(target.name);
      };
}
