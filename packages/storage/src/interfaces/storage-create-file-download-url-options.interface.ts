/** Options for {@link StorageService.createFileDownloadUrl}. */
export interface StorageCreateFileDownloadUrlOptions {
  /** Identity for which the caller authorized the download (written to JWT `sub`). */
  subject: string;

  /** Overrides `download.expiresIn` for this link (in seconds, between 1 and 604800). */
  expiresIn?: number;
}
