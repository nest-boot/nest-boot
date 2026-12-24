/**
 * Capitalizes a lowercase filename segment into its PascalCase identifier spelling.
 * @param segment - Lowercase hyphen-delimited filename segment.
 * @returns PascalCase identifier segment matching `toKebabCase`.
 */
function capitalizeSegment(segment: string): string {
  if (/^oauth\d*$/.test(segment)) {
    return `OAuth${segment.slice("oauth".length)}`;
  }
  if (/^graphql\d*$/.test(segment)) {
    return `GraphQL${segment.slice("graphql".length)}`;
  }
  return `${segment.charAt(0).toUpperCase()}${segment.slice(1)}`;
}

/**
 * Converts a kebab-case filename stem back into a camelCase or PascalCase identifier
 * matching `toKebabCase` (for example `oauth` -> `OAuth`, `resolve-i18n-options` -> `resolveI18nOptions`).
 * @param stem - Hyphenated filename stem.
 * @param pascal - Whether to capitalize the leading segment for class names.
 * @returns Reconstructed camelCase or PascalCase identifier stem.
 */
export function fromKebabCase(stem: string, pascal = false): string {
  return stem
    .split("-")
    .filter(Boolean)
    .map((segment, index) => {
      const lower = segment.toLowerCase();
      if (!pascal && index === 0) {
        return lower;
      }
      return capitalizeSegment(lower);
    })
    .join("");
}
