import type { UploadFileFromUrlOptions } from "../interfaces/upload-file-from-url-options.interface.js";
import type { UploadFileOptions } from "../interfaces/upload-file-options.interface.js";
import type { FileData } from "./file-data.type.js";

/** Source and staging options for a managed file upload. */
export type FileUploadSource =
  | { data: FileData; options: UploadFileOptions }
  | { url: string; options?: UploadFileFromUrlOptions };
