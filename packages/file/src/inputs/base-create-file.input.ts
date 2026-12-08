import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { BaseFileFieldsInput } from "./base-file-fields.input.js";

/** Shared file import fields for creating a managed file. */
@InputType({ isAbstract: true })
export abstract class BaseCreateFileInput extends BaseFileFieldsInput {
  @Field(() => String, {
    description:
      "HTTP or HTTPS source URL to import into permanent file storage (typically `TemporaryFileUpload.resourceUrl`).",
  })
  @ZodField((z) =>
    z
      .string()
      .max(8192)
      .pipe(z.url({ protocol: /^https?$/ })),
  )
  originalSource!: string;
}
