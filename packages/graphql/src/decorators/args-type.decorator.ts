import type { ArgsType as NestArgsType } from "@nestjs/graphql";

import { withTypeInheritance } from "../utils/with-type-inheritance.util.js";

export const ArgsType: typeof NestArgsType = withTypeInheritance("ArgsType");
