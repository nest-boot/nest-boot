import type { StorageUploadLimit } from "./storage-upload-limit.interface.js";

/** Configures temporary file upload rules and the optional REST upload route. */
export interface StorageUploadOptions {
  /** Mounts the REST upload endpoint (`POST /uploads` by default). Defaults to false. */
  enabled?: boolean;

  /** Static route path under the Nest global prefix for the REST upload endpoint. Defaults to `/uploads`. */
  path?: string;

  /**
   * Class decorators applied to the upload controller, defaulting to `[]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];

  /** Presigned upload and temporary resource URL expiration in seconds. Defaults to 86,400 (one day). */
  expiresIn?: number;

  /**
   * Default timeout in milliseconds for server-side upload operations
   * (`uploadFile`, `uploadTemporaryFile`, and `uploadFileFromUrl`). Defaults to 30,000 ms.
   */
  timeout?: number;

  /**
   * Ordered MIME type and byte-size rules enforced on `createTemporaryFileUploadUrl`
   * and by default on `uploadFileFromUrl` (first matching MIME rule wins).
   * Defaults to `DEFAULT_STORAGE_UPLOAD_LIMITS`.
   */
  limits?: readonly StorageUploadLimit[];
}
