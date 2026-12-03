/** Options for {@link FileLinkService.createFileDownloadUrl}. */
export interface FileDownloadUrlOptions {
  /** Identity for which the caller authorized the download (written to JWT `sub`). */
  subject: string;

  /** Media type stored on the authorized File. */
  mimeType?: string | null;

  /** Overrides `redirect.expiresIn` for this link (in seconds, between 1 and 604800). */
  expiresIn?: number;
}
