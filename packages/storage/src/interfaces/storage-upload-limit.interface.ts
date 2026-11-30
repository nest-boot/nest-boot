/** Defines file size and MIME type constraints for temporary and URL-based file uploads. */
export interface StorageUploadLimit {
  /** Maximum file size in bytes. */
  fileSize: number;

  /** Allowed MIME type patterns (supports case-insensitive glob matching via picomatch). */
  mimeTypes: readonly string[];
}
