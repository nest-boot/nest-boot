import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { urlIdentifierSchema } from "../../common/constants/url-identifier.constants.js";

/**
 * Input for updating a workspace.
 */
@InputType({
  description:
    "Replacement display name or URL slug for an existing workspace. Omit a field to keep its current value.",
})
export class UpdateWorkspaceInput {
  /** New workspace name. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement display name for the workspace.",
  })
  name?: string;

  /** New workspace URL slug. */
  @ZodField(() => urlIdentifierSchema.optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement unique URL-safe slug for the workspace.",
  })
  slug?: string;
}
