import { createRequire } from "node:module";
import path from "node:path";

const requireFromHere = createRequire(import.meta.url);

/**
 * Resolves the bundled `mastra/dist/studio` directory path when the optional
 * `mastra` peer dependency is installed.
 * @returns Absolute path to the Mastra Studio distribution directory, or `null` when unavailable
 */
export function resolveMastraStudioDistDir(): string | null {
  try {
    const mastraPkgPath = requireFromHere.resolve("mastra/package.json");
    return path.join(path.dirname(mastraPkgPath), "dist", "studio");
  } catch {
    return null;
  }
}
