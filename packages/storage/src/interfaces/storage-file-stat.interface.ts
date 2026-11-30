/** Object metadata returned by {@link StorageService.statFile}. */
export interface StorageFileStat {
  /** File size in bytes. */
  size: number;

  /** MIME type reported by S3, when present. */
  contentType?: string;

  /** File modification timestamp reported by S3. */
  lastModified?: Date;

  /** File entity tag reported by S3. */
  etag?: string;

  /** User-defined metadata reported by S3, when non-empty. */
  metadata?: Record<string, string>;
}
