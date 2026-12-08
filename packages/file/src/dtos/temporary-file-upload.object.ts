import { Field, ObjectType } from "@nest-boot/graphql";

import { TemporaryFileUploadField } from "./temporary-file-upload-field.object.js";

/** GraphQL object representing a presigned temporary file upload target and its resource URL. */
@ObjectType({
  description:
    "Presigned multipart `POST` upload instructions and staged resource URL for uploading a temporary file directly to object storage.",
})
export class TemporaryFileUpload {
  /** Presigned POST destination URL. */
  @Field(() => String, {
    description:
      "Destination URL to which the multipart `POST` upload request must be sent.",
  })
  url!: string;

  /** Temporary presigned GET URL for previewing and uploading the staged file into permanent storage. */
  @Field(() => String, {
    description:
      "Temporary presigned `GET` URL referencing the staged upload; pass as `originalSource` to `createUserFile` or `createWorkspaceFile`.",
  })
  resourceUrl!: string;

  /** Form fields required for the presigned POST upload. */
  @Field(() => [TemporaryFileUploadField], {
    description:
      "Multipart form fields that must precede the file payload in the `POST` upload request.",
  })
  fields!: TemporaryFileUploadField[];
}
