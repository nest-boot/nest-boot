import type { FileUploadLimit } from "./interfaces/file-upload-limit.interface.js";
import { parseFileSize } from "./utils/parse-file-size.util.js";

/** Absolute maximum size of a managed file, in bytes (1 GB). */
export const MAX_FILE_SIZE = parseFileSize("1GB");

/** Maximum number of temporary file upload URLs that can be requested in a single createTemporaryFileUploads mutation. */
export const MAX_TEMPORARY_FILE_UPLOAD_BATCH_SIZE = 100;

/** MIME types accepted by default, all with the same per-file size limit. */
export const DEFAULT_FILE_UPLOAD_LIMITS: readonly FileUploadLimit[] = [
  {
    fileSize: MAX_FILE_SIZE,
    mimeTypes: [
      "image/apng",
      "image/avif",
      "image/bmp",
      "image/gif",
      "image/heic",
      "image/heif",
      "image/jpeg",
      "image/png",
      "image/tiff",
      "image/vnd.microsoft.icon",
      "image/webp",
      "image/x-icon",
      "application/pdf",
      "application/rtf",
      "application/msword",
      "application/vnd.ms-excel",
      "application/vnd.ms-powerpoint",
      "application/vnd.openxmlformats-officedocument.*",
      "application/vnd.oasis.opendocument.*",
      "text/plain",
      "text/csv",
      "text/markdown",
      "text/tab-separated-values",
      "application/json",
      "audio/*",
      "video/*",
      "application/zip",
      "application/x-zip-compressed",
      "application/gzip",
      "application/x-gzip",
      "application/x-tar",
      "application/x-7z-compressed",
      "application/vnd.rar",
      "application/x-rar-compressed",
      "application/x-bzip2",
      "application/zstd",
    ],
  },
];
