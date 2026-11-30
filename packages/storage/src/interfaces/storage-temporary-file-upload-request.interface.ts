/** File metadata used to request a temporary file upload URL. */
export interface StorageTemporaryFileUploadRequest {
  /** Original file name including its extension. */
  name: string;

  /** File size in bytes. */
  fileSize: number;

  /** MIME type reported for the file. */
  mimeType: string;
}
