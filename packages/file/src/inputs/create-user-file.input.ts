import { InputType } from "@nest-boot/graphql";

import { BaseCreateFileInput } from "./base-create-file.input.js";

/** Input for importing a user-owned file. */
@InputType({
  description:
    "Source URL and optional metadata for importing a file owned by the current authenticated user.",
})
export class CreateUserFileInput extends BaseCreateFileInput {}
