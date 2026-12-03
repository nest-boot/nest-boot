import { Field, InputType, Int } from "@nest-boot/graphql";

/** GraphQL input for requesting a temporary file upload URL. */
@InputType()
export class TemporaryFileUploadInput {
  /** Original file name including extension. */
  @Field(() => String)
  name!: string;

  /** File size in bytes. */
  @Field(() => Int)
  fileSize!: number;

  /** MIME type of the file. */
  @Field(() => String)
  mimeType!: string;
}
