import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { WorkspaceCustomViewResourceType } from "../enums/custom-view-resource-type.enum.js";
import {
  customViewDefinitionSchema,
  customViewNameSchema,
} from "../schemas/custom-view-definition.schema.js";
import { CustomViewDefinition } from "./custom-view-definition.input.js";

@InputType({ description: "Configuration of a new workspace view." })
export class CreateWorkspaceCustomViewInput {
  @Field(() => WorkspaceCustomViewResourceType, {
    description: "List resource to which this configuration applies.",
  })
  @ZodField((z) =>
    z
      .string()
      .refine(
        (key) => Object.hasOwn(WorkspaceCustomViewResourceType, key),
        "Unknown workspace view resource",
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
  @Field(() => Boolean, {
    nullable: true,
    description: "Share the view with authorized members of this workspace.",
  })
  @ZodField((z) => z.boolean().optional())
  shared?: boolean;
}
