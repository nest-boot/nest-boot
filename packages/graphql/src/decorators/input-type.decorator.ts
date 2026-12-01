import type { InputType as NestInputType } from "@nestjs/graphql";

import { withTypeInheritance } from "../utils/with-type-inheritance.util.js";

export const InputType: typeof NestInputType = withTypeInheritance("InputType");
