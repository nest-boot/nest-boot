/**
 * Percent-encodes each `/` segment of a storage path using RFC 3986 / Smithy S3 URI encoding.
 * @param path - Forward-slash-delimited path.
 * @returns Percent-encoded path preserving `/` delimiters.
 */
export function encodeStoragePath(path: string): string {
  return path
    .split("/")
    .map((segment) =>
      encodeURIComponent(segment).replace(
        /[!'()*]/g,
        (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    )
    .join("/");
}
