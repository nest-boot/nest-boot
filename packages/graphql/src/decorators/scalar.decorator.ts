import { SetMetadata } from "@nestjs/common";

import {
  SCALAR_NAME_METADATA,
  SCALAR_TYPE_METADATA,
} from "../graphql.constants.js";
import type { ReturnTypeFunc } from "../types/return-type-func.type.js";

/**
 * Decorator that marks a class as a GraphQL scalar.
 * @param name Name exposed in the schema.
 * @param typeFunc Returns the type represented by this scalar.
 * @returns Class decorator registering a scalar implementation.
 */
export function Scalar(
  name: string,
  typeFunc?: ReturnTypeFunc,
): ClassDecorator {
  return (target) => {
    SetMetadata(SCALAR_NAME_METADATA, name)(target);
    SetMetadata(SCALAR_TYPE_METADATA, typeFunc)(target);
  };
}
