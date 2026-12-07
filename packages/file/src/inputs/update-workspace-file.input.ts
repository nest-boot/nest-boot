import { InputType } from "@nest-boot/graphql";

import { BaseFileFieldsInput } from "./base-file-fields.input.js";

/** Input for updating a workspace-owned file. */
@InputType()
export class UpdateWorkspaceFileInput extends BaseFileFieldsInput {}
