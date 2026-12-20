export const fileUuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[47][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/**
 * Keeps arbitrary IDs in one path segment and preserves existing UUID addresses.
 * @param id - Canonical file ID.
 * @returns Storage-safe file name without the extension.
 */
export function fileKeySegment(id: string): string {
  return fileUuid.test(id) ? id : `id-${Buffer.from(id).toString("base64url")}`;
}
