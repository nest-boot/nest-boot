import type { GetObjectCommandInput } from "@aws-sdk/client-s3";

/** Options for {@link StorageService.readFile}. */
export interface StorageReadFileOptions extends Omit<
  GetObjectCommandInput,
  "Bucket" | "Key"
> {
  /** Character encoding for a string result; omit or use `null` for a Buffer. */
  encoding?: BufferEncoding | null;

  /** Optional signal that aborts the S3 request. */
  signal?: AbortSignal;
}
