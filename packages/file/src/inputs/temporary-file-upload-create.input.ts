import { Field, InputType, Int } from "@nest-boot/graphql";

/** GraphQL input for requesting a temporary file upload URL. */
@InputType({
  description:
    "File name, byte size, and MIME type for requesting a presigned temporary upload target.",
})
export class TemporaryFileUploadCreateInput {
  /** Original file name including extension. */
  @Field(() => String, {
    description: "Original file name including extension.",
  })
  name!: string;

  /** File size in bytes. */
  @Field(() => Int, {
    description: "Exact file size in bytes to authorize for upload.",
  })
  fileSize!: number;

  /** MIME type of the file. */
  @Field(() => String, {
    description:
      "MIME media type of the file to upload (such as `image/png` or `application/pdf`).",
  })
  mimeType!: string;
}
