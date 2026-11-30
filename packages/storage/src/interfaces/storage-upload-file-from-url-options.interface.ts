/** Options for {@link StorageService.uploadFileFromUrl}. */
export interface StorageUploadFileFromUrlOptions {
  /** Allowed MIME type glob patterns (via picomatch) overriding `upload.limits` for this call. */
  allowedMimeTypes?: readonly string[];

  /** Explicit file extension override when uploading from a URL (for example `"png"` or `".png"`). */
  extension?: string;

  /** Maximum allowed file size in bytes, overriding the matched `upload.limits` rule for this call. */
  maxFileSize?: number;

  /** Optional signal that aborts external HTTP fetching and S3 upload. */
  signal?: AbortSignal;

  /** Total upload timeout in milliseconds covering external URL fetching and S3 persistence. Overrides `upload.timeout` for this call. */
  timeout?: number;
}
