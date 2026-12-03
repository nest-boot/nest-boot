const permanentKey =
  /^files\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[^/\\]+$/;

/**
 * @param key - Storage-relative key requested for signing or download.
 * @returns Whether the key uses the permanent dated file layout and a v4 or v7 file ID.
 */
export function isPermanentFileKey(key: string): boolean {
  return permanentKey.test(key);
}
