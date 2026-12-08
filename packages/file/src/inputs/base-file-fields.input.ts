import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { filenameSchema } from "../schemas/filename.schema.js";

/** Shared mutable file metadata fields. */
@InputType({ isAbstract: true })
export abstract class BaseFileFieldsInput {
  @Field(() => String, {
    nullable: true,
    description:
      "Display file name including extension. Defaults to the name from `originalSource` on creation, or keeps the current name when omitted on update.",
  })
  @ZodField(filenameSchema.optional())
  filename?: string;

  @Field(() => String, {
    nullable: true,
    description:
      "Optional accessibility alternative text up to 1,000 characters. Pass null to clear.",
  })
  @ZodField((z) => z.string().trim().max(1000).nullable().optional())
  alt?: string | null;
}
