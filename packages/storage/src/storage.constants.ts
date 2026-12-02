/** Internal symbol used by StorageDownloadController to resolve verified redirects. */
export const RESOLVE_FILE_DOWNLOAD_URL = Symbol("RESOLVE_FILE_DOWNLOAD_URL");

export const MISSING_FILE_DOWNLOAD_SEGMENT = "404";

/** Internal hook for persisting the destination before the first object write. */
export const UPLOAD_MANAGED_FILE = Symbol("UPLOAD_MANAGED_FILE");

/** Per-domain registration of file reference owner entities. */
export const FILE_REFERENCE_OWNERS = Symbol("FILE_REFERENCE_OWNERS");

export const STORAGE_ENTITIES = Symbol("StorageEntities");
