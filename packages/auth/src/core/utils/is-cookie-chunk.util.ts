/**
 * Returns whether the name identifies a numbered chunk of the base cookie.
 * @param name - Name used to identify the resource.
 * @param cookieName - Base name of the cookie whose chunks are matched.
 * @returns Whether the name identifies a numbered chunk of the base cookie.
 */
export function isCookieChunk(name: string, cookieName: string): boolean {
  const prefix = `${cookieName}.`;
  if (!name.startsWith(prefix)) {
    return false;
  }

  const suffix = name.slice(prefix.length);
  const index = Number(suffix);
  return Number.isSafeInteger(index) && index >= 0 && String(index) === suffix;
}
