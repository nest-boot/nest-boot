import type { ObjectType as NestObjectType } from "@nestjs/graphql";

import { withTypeInheritance } from "../utils/with-type-inheritance.util.js";

export const ObjectType: typeof NestObjectType =
  withTypeInheritance("ObjectType");
