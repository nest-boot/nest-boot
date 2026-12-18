/**
 * @param text Path segment to normalize.
 * @returns Path with a leading slash.
 */
function addStartingSlash(text: string) {
  if (!text) {
    return text;
  }
  return !text.startsWith("/") ? "/" + text : text;
}

/**
 * @param text Path segment to normalize.
 * @returns Path without a trailing slash.
 */
function stripEndingSlash(text: string) {
  if (!text) {
    return text;
  }
  return text.endsWith("/") && text.length > 1
    ? text.slice(0, text.length - 1)
    : text;
}

/**
 * @param path Endpoint path.
 * @returns Normalized GraphQL endpoint path.
 */
export function normalizeRoutePath(path: string) {
  path = addStartingSlash(path);
  return stripEndingSlash(path);
}
