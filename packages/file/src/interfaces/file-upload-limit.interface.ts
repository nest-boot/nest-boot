/** Defines file size and MIME type constraints for temporary and URL-based file uploads. */
export interface FileUploadLimit {
  /** Maximum file size as a byte count or a string such as "5MB", up to "1GB" (2³⁰ bytes). */
  fileSize: number | string;

  /** Allowed MIME type patterns (supports case-insensitive glob matching via picomatch). */
  mimeTypes: readonly string[];
}
