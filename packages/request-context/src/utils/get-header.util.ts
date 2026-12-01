/**
 * Returns header value, joining multiple values when necessary.
 * @param headers - HTTP headers associated with the request or response.
 * @param name - Name used to identify the resource.
 * @returns Header value, joining multiple values when necessary.
 */
export function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const entry = Object.entries(headers).find(
    ([headerName]) => headerName.toLowerCase() === name,
  );
  const value = entry?.[1];

  return Array.isArray(value) ? value.join("; ") : value;
}
