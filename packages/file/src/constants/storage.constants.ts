import picomatch from "picomatch";

export const DEFAULT_FILE_URL_EXPIRES_IN = 24 * 60 * 60;

export const DEFAULT_UPLOAD_TIMEOUT_MS = 30_000;

export const TEMPORARY_DIRECTORY = "tmp";

export const STORAGE_TOKEN_META_KEY = "storage-upload-token";

export const isSafeInlinePreviewMimeType = picomatch(
  [
    "image/apng",
    "image/avif",
    "image/bmp",
    "image/gif",
    "image/jpeg",
    "image/png",
    "image/vnd.microsoft.icon",
    "image/webp",
    "application/pdf",
    "audio/*",
    "video/*",
  ],
  { nocase: true },
);
