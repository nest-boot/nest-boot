import type { InterfaceType as NestInterfaceType } from "@nestjs/graphql";

import { withTypeInheritance } from "../utils/with-type-inheritance.util.js";

export const InterfaceType: typeof NestInterfaceType =
  withTypeInheritance("InterfaceType");
