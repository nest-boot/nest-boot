/** Internal symbol used by FileDownloadController to resolve verified redirects. */
export const RESOLVE_FILE_DOWNLOAD_URL = Symbol("RESOLVE_FILE_DOWNLOAD_URL");

export const MISSING_FILE_DOWNLOAD_SEGMENT = "404";

/** Prepares a validated S3 copy for the managed file service. */
export const PREPARE_FILE_UPLOAD = Symbol("PREPARE_FILE_UPLOAD");

/** Per-domain registration of file reference owner entities. */
export const FILE_REFERENCE_OWNERS = Symbol("FILE_REFERENCE_OWNERS");

export const FILE_ENTITIES = Symbol("FileEntities");

/** Internal S3 deletion used by file retention. */
export const DELETE_FILE_OBJECT = Symbol("DELETE_FILE_OBJECT");
