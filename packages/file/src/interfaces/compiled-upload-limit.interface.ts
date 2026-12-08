/** Precompiled upload size rule for matching MIME types. */
export interface CompiledUploadLimit {
  /** Maximum permitted file size in bytes. */
  fileSize: number;
  /** Returns whether the normalized MIME type matches this rule. */
  matchesMimeType: (mimeType: string) => boolean;
}
