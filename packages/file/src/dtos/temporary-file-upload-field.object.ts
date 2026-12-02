import { Field, ObjectType } from "@nest-boot/graphql";

import type { TemporaryFileUploadFormField } from "../interfaces/temporary-file-upload-form-field.interface.js";

/** GraphQL object representing one required presigned POST form field. */
@ObjectType()
export class TemporaryFileUploadField implements TemporaryFileUploadFormField {
  /** Form field name. */
  @Field(() => String)
  name!: string;

  /** Form field value. */
  @Field(() => String)
  value!: string;
}
