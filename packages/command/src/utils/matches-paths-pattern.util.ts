import ts from "typescript";

/**
 * Checks whether an import specifier matches any configured TypeScript `paths` pattern.
 * @param specifier - Module specifier from the importing source file.
 * @param paths - Parsed `compilerOptions.paths` table.
 * @returns `true` when at least one pattern matches the specifier.
 */
export function matchesPathsPattern(
  specifier: string,
  paths: ts.MapLike<string[]> | undefined,
): boolean {
  if (!paths) {
    return false;
  }
  return Object.keys(paths).some((pattern) => {
    const [prefix, suffix] = pattern.split("*");
    return suffix === undefined
      ? specifier === prefix
      : specifier.length >= prefix.length + suffix.length &&
          specifier.startsWith(prefix) &&
          specifier.endsWith(suffix);
  });
}
