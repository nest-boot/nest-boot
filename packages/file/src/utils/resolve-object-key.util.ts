import { normalizeStoragePath } from "./normalize-storage-path.util.js";

/**
 * Resolves a storage-relative path into an S3 object key prefixed by `rootPath`.
 * @param rootPath - Normalized bucket key prefix.
 * @param path - Storage-relative object path.
 * @returns Full S3 object key within the bucket.
 */
export function resolveObjectKey(rootPath: string, path: string): string {
  const relative = normalizeStoragePath(path);
  if (!relative) {
    throw new TypeError("Storage path must not be empty");
  }

  return rootPath ? `${rootPath}/${relative}` : relative;
}
