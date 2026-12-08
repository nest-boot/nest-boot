import type { GetObjectCommandInput } from "@aws-sdk/client-s3";

/** Options for presigning an S3 `GetObject` URL against a storage-relative object key. */
export interface PresignGetObjectOptions extends Omit<
  GetObjectCommandInput,
  "Bucket" | "Key"
> {
  expiresIn: number;
  signingDate?: Date;
}
