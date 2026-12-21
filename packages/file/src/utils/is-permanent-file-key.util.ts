import { fileUuid } from "./file-key-segment.util.js";

const permanentKey = /^files\/\d{4}\/\d{2}\/\d{2}\/([A-Za-z0-9_-]+)\.[^/\\]+$/;

/**
 * @param key - Storage-relative key requested for signing or download.
 * @returns Whether the key uses the permanent dated file layout and a supported file ID segment.
 */
export function isPermanentFileKey(key: string): boolean {
  const segment = permanentKey.exec(key)?.[1];
  return !!segment && (fileUuid.test(segment) || segment.startsWith("id-"));
}
