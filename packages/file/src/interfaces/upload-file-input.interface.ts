import type { FileData } from "../types/file-data.type.js";
import type { UploadFileOptions } from "./upload-file-options.interface.js";

export interface UploadFileInput extends UploadFileOptions {
  filename: string;
  data: FileData;
}
