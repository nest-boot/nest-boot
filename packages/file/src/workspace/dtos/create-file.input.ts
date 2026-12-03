import { Field, InputType } from "@nest-boot/graphql";
import { ZodField } from "@nest-boot/validator";

import { FileFieldsInput } from "./file-fields.input.js";

@InputType()
export class CreateFileInput extends FileFieldsInput {
  @Field(() => String)
  @ZodField((z) =>
    z
      .string()
      .max(8192)
      .pipe(z.url({ protocol: /^https?$/ })),
  )
  originalSource!: string;
}
