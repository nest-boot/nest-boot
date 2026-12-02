import type { TemporaryFileUploadFormField } from "./temporary-file-upload-form-field.interface.js";

/** Presigned POST upload target and temporary online resource URL returned to an uploader. */
export interface TemporaryFileUploadTarget {
  /** Presigned POST destination URL where the multipart form must be submitted. */
  url: string;

  /** Temporary presigned GET URL for previewing the uploaded file and passing to {@link ManagedFileService.uploadFileFromUrl}. */
  resourceUrl: string;

  /** Form fields that must accompany the multipart POST upload. */
  fields: TemporaryFileUploadFormField[];
}
