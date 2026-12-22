import { InputType } from "@nest-boot/graphql";

import { BaseFileCreateInput } from "./base-file-create.input.js";

/** Input for importing a workspace-owned file. */
@InputType({
  description:
    "Source URL and optional metadata for importing a file owned by the current workspace.",
})
export class WorkspaceFileCreateInput extends BaseFileCreateInput {}
