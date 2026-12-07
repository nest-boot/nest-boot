import type { QueueOptions } from "@nest-boot/queue";

import type { FileRedirectOptions } from "./file-redirect-options.interface.js";
import type { FileS3Options } from "./file-s-3-options.interface.js";
import type { FileScopeOptions } from "./file-scope-options.interface.js";
import type { FileUploadOptions } from "./file-upload-options.interface.js";

/** Configuration for database-backed files and their uploads and signed file redirects. */
export interface FileModuleOptions {
  /** S3 settings. Explicit values take precedence over the corresponding S3_* variables. */
  s3?: FileS3Options;

  /** Upload policies and temporary upload mutation. */
  upload?: FileUploadOptions;

  /** Signed download links and their redirect route. */
  redirect?: FileRedirectOptions;

  /** Redis connection and prefix shared by the file import producer and worker. */
  queue?: Pick<QueueOptions, "connection" | "prefix">;

  /** User-owned file persistence and GraphQL operations. */
  user?: FileScopeOptions;

  /** Workspace-owned file persistence and GraphQL operations. */
  workspace?: FileScopeOptions;
}
