import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import {
  languageSchema,
  timezoneSchema,
} from "../../common/schemas/regional-preferences.schema.js";
/** Current-user profile update input. */
@InputType({
  description:
    "Profile fields to update on the current authenticated user. Omit a field to keep its current value.",
})
export class CurrentUserUpdateInput {
  /** New user display name. */
  @ZodField((z) => z.string().trim().min(1).max(255).optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement display name for the current user.",
  })
  name?: string;

  /** New avatar URL, or `null` to remove the avatar. */
  @ZodField((z) => z.string().max(255).nullish())
  @Field(() => String, {
    nullable: true,
    description: "Replacement avatar image URL, or null to remove the avatar.",
  })
  image?: string | null;

  /** New IANA time zone preference. */
  @ZodField(timezoneSchema.optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement IANA time zone for this user.",
  })
  timezone?: string;

  /** New ISO 639-1 language preference. */
  @ZodField(languageSchema.optional())
  @Field(() => String, {
    nullable: true,
    description: "Replacement ISO 639-1 language code for this user.",
  })
  language?: string;
}
