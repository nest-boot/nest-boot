import type { Abstract } from "@nestjs/common";
import { SetMetadata } from "@nestjs/common";

import { ClassType } from "../enums/class-type.enum.js";
import { CLASS_TYPE_METADATA } from "../graphql.constants.js";

/**
 *
 * @param target Class or prototype declaring the member.
 * @param classType Kind of GraphQL declaration.
 */
export function addClassTypeMetadata(
  target: Abstract<object>,
  classType: ClassType,
) {
  const decoratorFactory: ClassDecorator = SetMetadata(
    CLASS_TYPE_METADATA,
    classType,
  );
  decoratorFactory(target);
}
