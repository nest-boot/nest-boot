/** Defines file size and MIME type constraints for temporary and URL-based file uploads. */
export interface FileUploadLimit {
  /** Maximum file size in bytes, up to 1 GB (1,000,000,000 bytes). */
  fileSize: number;

  /** Allowed MIME type patterns (supports case-insensitive glob matching via picomatch). */
  mimeTypes: readonly string[];
}
