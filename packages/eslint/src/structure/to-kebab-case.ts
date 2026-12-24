/**
 * Converts a camelCase or PascalCase identifier stem into a kebab-case filename stem
 * without splitting letters and digits within the same word or breaking established
 * `GraphQL` and `OAuth` spellings (for example `S3` -> `s3`, `OAuth` -> `oauth`,
 * `GraphQL` -> `graphql`, `Ipv6`/`IPv6` -> `ipv6`, `I18n` -> `i18n`).
 * @param identifier - Declaration identifier stem.
 * @returns Normalized kebab-case filename stem.
 */
export function toKebabCase(identifier: string): string {
  return identifier
    .replaceAll("GraphQL", "Graphql")
    .replaceAll("OAuth", "Oauth")
    .replace(
      /([A-Z]{2,})v(\d+)/g,
      (_, prefix: string, digits: string) =>
        `${prefix.charAt(0)}${prefix.slice(1).toLowerCase()}v${digits}`,
    )
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[_\s]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}
