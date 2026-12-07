import { InputType } from "@nest-boot/graphql";

import { BaseCreateFileInput } from "./base-create-file.input.js";

/** Input for importing a user-owned file. */
@InputType()
export class CreateUserFileInput extends BaseCreateFileInput {}
