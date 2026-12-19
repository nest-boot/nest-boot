import type { Abstract } from "@nestjs/common";

import { OBJECT_TYPE_DECLARATION } from "../graphql.constants.js";
import type { ObjectTypeMetadata } from "../schema-builder/interfaces/object-type-metadata.interface.js";

/**
 * Reads the name declared by `@ObjectType()` before a schema is built.
 * @param target Class to inspect.
 * @returns The declared name, or undefined if the class has no own object declaration.
 */
export function getObjectTypeName(
  target: Abstract<object>,
): string | undefined {
  const declaration: ObjectTypeMetadata | undefined = Reflect.getOwnMetadata(
    OBJECT_TYPE_DECLARATION,
    target,
  );
  return declaration?.name;
}
