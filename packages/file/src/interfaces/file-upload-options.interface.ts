import type { FileSsrfOptions } from "./file-ssrf-options.interface.js";
import type { FileUploadLimit } from "./file-upload-limit.interface.js";

/** Settings for staged uploads, server-side imports and the temporary upload mutation. */
export interface FileUploadOptions {
  /** Class decorators applied only to the createTemporaryFileUploads resolver. Defaults to []. */
  decorators?: ClassDecorator[];

  /** Protection applied when importing files from external HTTP(S) URLs. */
  ssrf?: FileSsrfOptions;

  /** Presigned upload and temporary resource URL expiration in seconds. Defaults to 86,400 (one day). */
  expiresIn?: number;

  /**
   * Default timeout in milliseconds for server-side upload operations
   * (`uploadFile` and `uploadFileFromUrl`). Defaults to 30,000 ms.
   */
  timeout?: number;

  /**
   * Ordered MIME type and byte-size rules enforced on `createTemporaryFileUploadUrl`
   * and by default on `uploadFileFromUrl` (first matching MIME rule wins).
   * Defaults to `DEFAULT_FILE_UPLOAD_LIMITS`.
   */
  limits?: readonly FileUploadLimit[];
}
