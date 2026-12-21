import type { EntityPrimaryKeyOptions } from "@nest-boot/database";
import type { QueueOptions } from "@nest-boot/queue";

import type { FileRedirectOptions } from "./file-redirect-options.interface.js";
import type { FileS3Options } from "./file-s-3-options.interface.js";
import type { FileUploadOptions } from "./file-upload-options.interface.js";

/** Runtime configuration for database-backed files, uploads, and signed file redirects. */
export interface FileModuleOptions extends EntityPrimaryKeyOptions {
  /** S3 settings. Explicit values take precedence over the corresponding S3_* variables. */
  s3?: FileS3Options;

  /** Upload policies for staged uploads and server-side imports. */
  upload?: FileUploadOptions;

  /** Runtime settings for signed download links. */
  redirect?: FileRedirectOptions;

  /** Redis connection and prefix shared by the file import producer and worker. */
  queue?: Pick<QueueOptions, "connection" | "prefix">;
}
