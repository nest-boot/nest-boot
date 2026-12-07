import { InputType } from "@nest-boot/graphql";

import { BaseCreateFileInput } from "./base-create-file.input.js";

/** Input for importing a workspace-owned file. */
@InputType()
export class CreateWorkspaceFileInput extends BaseCreateFileInput {}
