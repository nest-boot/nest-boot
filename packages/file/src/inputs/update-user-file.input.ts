import { InputType } from "@nest-boot/graphql";

import { BaseFileFieldsInput } from "./base-file-fields.input.js";

/** Input for updating a user-owned file. */
@InputType()
export class UpdateUserFileInput extends BaseFileFieldsInput {}
