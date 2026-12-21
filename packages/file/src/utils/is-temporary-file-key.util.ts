import { TEMPORARY_DIRECTORY } from "../file.constants.js";

const TEMPORARY_FILENAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?:\.[^/\\]+)?$/i;

/**
 * Checks the key format generated for temporary objects beneath the storage root.
 * @param key - Storage-relative object key.
 * @returns Whether the key contains a UUIDv7 filename under `tmp/`.
 */
export function isTemporaryFileKey(key: string): boolean {
  const prefix = `${TEMPORARY_DIRECTORY}/`;
  return (
    key.startsWith(prefix) &&
    TEMPORARY_FILENAME_PATTERN.test(key.slice(prefix.length))
  );
}
