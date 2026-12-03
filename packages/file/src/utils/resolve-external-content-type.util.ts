import mimeTypes from "mime-types";

/**
 * Resolves the MIME type for a fetched external file using response headers or URL extension.
 * @param responseContentType - Normalized `Content-Type` header from the remote server.
 * @param pathname - Final URL pathname.
 * @returns Resolved MIME type.
 */
export function resolveExternalContentType(
  responseContentType: string | undefined,
  pathname: string,
): string {
  if (
    responseContentType &&
    responseContentType !== "application/octet-stream"
  ) {
    return responseContentType;
  }
  const lookedUp = mimeTypes.lookup(pathname);
  return lookedUp !== false
    ? lookedUp
    : (responseContentType ?? "application/octet-stream");
}
