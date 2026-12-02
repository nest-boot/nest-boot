import type { QueueOptions } from "@nest-boot/queue";

import type { FileDownloadOptions } from "./file-download-options.interface.js";
import type { FileS3Options } from "./file-s-3-options.interface.js";
import type { FileUploadOptions } from "./file-upload-options.interface.js";

/** Configuration for database-backed files and their upload and download endpoints. */
export interface FileModuleOptions {
  /** Redis connection and prefix shared by the file import producer and worker. */
  queue?: Pick<QueueOptions, "connection" | "prefix">;

  /** S3 settings. Explicit values take precedence over the corresponding S3_* variables. */
  s3?: FileS3Options;

  /** Upload policies and temporary upload endpoints. */
  upload?: FileUploadOptions;

  /** Signed download links and their redirect route. */
  download?: FileDownloadOptions;
}
