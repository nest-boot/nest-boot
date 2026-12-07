import type { PutObjectCommandInput } from "@aws-sdk/client-s3";

/** Options for server-side file uploads via {@link UserFileService.uploadUserFile} and {@link WorkspaceFileService.uploadWorkspaceFile}. */
export interface UploadFileOptions extends Omit<
  PutObjectCommandInput,
  "Body" | "Bucket" | "ContentType" | "Key"
> {
  /** MIME type stored as S3 `ContentType` and used to infer the file extension when `extension` is omitted. */
  contentType: string;

  /** Explicit file extension (for example `"png"` or `".png"`). */
  extension?: string;

  /** Character encoding used when the input data is a string. */
  encoding?: BufferEncoding;

  /** Keep uploaded multipart pieces when the upload fails. Defaults to false. */
  leavePartsOnError?: boolean;

  /** Multipart upload part size in bytes. The AWS minimum is 5 MiB. */
  partSize?: number;

  /** Number of multipart upload parts processed concurrently. Defaults to 4. */
  queueSize?: number;

  /** Optional signal that aborts the upload. */
  signal?: AbortSignal;

  /** Upload timeout in milliseconds. Overrides `upload.timeout` for this call. */
  timeout?: number;
}
