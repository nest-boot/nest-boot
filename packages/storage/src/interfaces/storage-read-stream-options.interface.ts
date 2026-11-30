import type { GetObjectCommandInput } from "@aws-sdk/client-s3";

/** Options for {@link StorageService.createReadStream}. */
export interface StorageReadStreamOptions extends Omit<
  GetObjectCommandInput,
  "Bucket" | "Key" | "Range"
> {
  /** Character encoding applied to emitted stream chunks. */
  encoding?: BufferEncoding;

  /** Inclusive final byte offset. */
  end?: number;

  /** Internal stream buffer size in bytes. */
  highWaterMark?: number;

  /** Optional signal that aborts the S3 request. */
  signal?: AbortSignal;

  /** Inclusive initial byte offset. */
  start?: number;
}
