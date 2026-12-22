import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import {
  customViewDefinitionSchema,
  customViewNameSchema,
} from "../schemas/custom-view-definition.schema.js";
import { CustomViewDefinition } from "./custom-view-definition.input.js";

@InputType({
  description:
    "Changes to a user view. Provide a definition to replace the complete configuration.",
})
export class UserCustomViewUpdateInput {
  @Field(() => ID, { description: "ID of the view to change." })
  @ZodField((z) => z.string())
  id!: string;

  @Field(() => String, {
    nullable: true,
    description: "Replacement display name.",
  })
  @ZodField(customViewNameSchema.optional())
  name?: string;

  @Field(() => CustomViewDefinition, {
    nullable: true,
    description: "Replacement list configuration.",
  })
  @ZodField(customViewDefinitionSchema.optional())
  definition?: CustomViewDefinition;
}
