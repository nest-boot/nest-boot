import picomatch from "picomatch";

export const BASE_MODULE_OPTIONS_TOKEN = Symbol("FILE_BASE_MODULE_OPTIONS");

export const MODULE_OPTIONS_TOKEN = Symbol("FILE_MODULE_OPTIONS");

export const FILE_REDIRECT_PATH = Symbol("FILE_REDIRECT_PATH");

export const DEFAULT_FILE_PATH = "files";

export const DEFAULT_FILE_URL_EXPIRES_IN = 24 * 60 * 60;

export const DEFAULT_UPLOAD_TIMEOUT_MS = 30_000;

export const MISSING_FILE_DOWNLOAD_SEGMENT = "404";

export const TEMPORARY_DIRECTORY = "tmp";

export const STORAGE_TOKEN_META_KEY = "storage-upload-token";

/** Per-domain registration of file reference owner entities. */
export const FILE_REFERENCE_OWNERS = Symbol("FILE_REFERENCE_OWNERS");
export const FILE_REFERENCE_GRAPHQL_SCOPE = Symbol(
  "FILE_REFERENCE_GRAPHQL_SCOPE",
);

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
