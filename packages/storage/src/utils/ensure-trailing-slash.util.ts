/**
 * Returns the endpoint URL guaranteed to end with a trailing slash.
 * @param endpointUrl - Configured S3 endpoint URL.
 * @returns Endpoint URL with a trailing slash.
 */
export function ensureTrailingSlash(endpointUrl: string): string {
  const url = new URL(endpointUrl);
  url.pathname = `${url.pathname.replace(/\/$/, "")}/`;
  return url.toString();
}
