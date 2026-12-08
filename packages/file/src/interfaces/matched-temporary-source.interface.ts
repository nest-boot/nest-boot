/** Verified temporary S3 object key and signed query digest. */
export interface MatchedTemporarySource {
  /** Canonical storage-relative temporary key (for example `"tmp/<uuid>.png"`). */
  key: string;
  /** SHA-256 hex digest of the presigned URL query string. */
  queryDigest: string;
}
