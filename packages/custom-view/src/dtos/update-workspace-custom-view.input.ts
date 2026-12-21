import { Field, ID, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import {
  customViewDefinitionSchema,
  customViewNameSchema,
} from "../schemas/custom-view-definition.schema.js";
import { CustomViewDefinition } from "./custom-view-definition.input.js";

@InputType({
  description:
    "Changes to a workspace view. Provide a definition to replace the complete configuration.",
})
export class UpdateWorkspaceCustomViewInput {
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
  @Field(() => Boolean, {
    nullable: true,
    description: "Share the view with authorized members of this workspace.",
  })
  @ZodField((z) => z.boolean().optional())
  shared?: boolean;
}
