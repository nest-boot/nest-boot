import type { StorageTemporaryFileUploadField } from "./storage-temporary-file-upload-field.interface.js";

/** Presigned POST upload target and temporary online resource URL returned to an uploader. */
export interface StorageTemporaryFileUploadUrl {
  /** Presigned POST destination URL where the multipart form must be submitted. */
  url: string;

  /** Temporary presigned GET URL for previewing the uploaded file and passing to {@link StorageService.uploadFileFromUrl}. */
  resourceUrl: string;

  /** Form fields that must accompany the multipart POST upload. */
  fields: StorageTemporaryFileUploadField[];
}
