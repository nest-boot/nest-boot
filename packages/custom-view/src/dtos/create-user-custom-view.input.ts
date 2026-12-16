import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { UserCustomViewResourceType } from "../enums/custom-view-resource-type.enum.js";
import {
  customViewDefinitionSchema,
  customViewNameSchema,
} from "../schemas/custom-view-definition.schema.js";
import { CustomViewDefinition } from "./custom-view-definition.input.js";

@InputType({ description: "Configuration of a new user view." })
export class CreateUserCustomViewInput {
  @Field(() => UserCustomViewResourceType, {
    description: "List resource to which this configuration applies.",
  })
  @ZodField((z) =>
    z
      .string()
      .refine(
        (key) => Object.hasOwn(UserCustomViewResourceType, key),
        "Unknown user view resource",
      ),
  )
  resourceType!: string;

  @Field(() => String, { description: "Display name of the view." })
  @ZodField(customViewNameSchema)
  name!: string;

  @Field(() => CustomViewDefinition, {
    description: "List configuration saved by the view.",
  })
  @ZodField(customViewDefinitionSchema)
  definition!: CustomViewDefinition;
}
