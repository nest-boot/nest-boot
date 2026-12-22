import { InputType } from "@nest-boot/graphql";

import { BaseFileCreateInput } from "./base-file-create.input.js";

/** Input for importing a user-owned file. */
@InputType({
  description:
    "Source URL and optional metadata for importing a file owned by the current authenticated user.",
})
export class UserFileCreateInput extends BaseFileCreateInput {}
