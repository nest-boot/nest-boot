import { InputType } from "@nest-boot/graphql";

import { BaseFileFieldsInput } from "./base-file-fields.input.js";

/** Input for updating a workspace-owned file. */
@InputType({
  description:
    "The metadata changes to apply to a workspace-owned file. Omit a field to keep its current value.",
})
export class UpdateWorkspaceFileInput extends BaseFileFieldsInput {}
