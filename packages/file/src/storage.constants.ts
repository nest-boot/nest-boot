/** Internal S3 GET signer used by temporary uploads and verified file links. */
export const PRESIGN_FILE_GET = Symbol("PRESIGN_FILE_GET");

export const MISSING_FILE_DOWNLOAD_SEGMENT = "404";

/** Prepares a validated S3 copy for the managed file service. */
export const PREPARE_FILE_UPLOAD = Symbol("PREPARE_FILE_UPLOAD");

/** Per-domain registration of file reference owner entities. */
export const FILE_REFERENCE_OWNERS = Symbol("FILE_REFERENCE_OWNERS");

/** Internal S3 deletion used by file retention. */
export const DELETE_FILE_OBJECT = Symbol("DELETE_FILE_OBJECT");

/** Optional signer shared by the file link service and redirect controller. */
export const FILE_JWT_SERVICE = Symbol("FILE_JWT_SERVICE");
