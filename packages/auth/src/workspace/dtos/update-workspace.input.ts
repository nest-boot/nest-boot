import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { urlIdentifierSchema } from "../../common/constants/url-identifier.constants.js";
import {
  languageSchema,
  timezoneSchema,
} from "../../common/schemas/regional-preferences.schema.js";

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

  /** New IANA time zone. */
  @ZodField(timezoneSchema.optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement IANA time zone for the workspace.",
  })
  timezone?: string;

  /** New ISO 639-1 language. */
  @ZodField(languageSchema.optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement ISO 639-1 language code for the workspace.",
  })
  language?: string;
}
