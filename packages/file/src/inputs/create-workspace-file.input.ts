import { InputType } from "@nest-boot/graphql";

import { BaseCreateFileInput } from "./base-create-file.input.js";

/** Input for importing a workspace-owned file. */
@InputType({
  description:
    "Source URL and optional metadata for importing a file owned by the current workspace.",
})
export class CreateWorkspaceFileInput extends BaseCreateFileInput {}
