/**
 * Loads a feature-specific peer and preserves failures inside installed packages.
 * @template T - Imported module namespace.
 * @param name - Package to install for this feature.
 * @param importer - Lazy ESM import.
 * @returns The requested module.
 * @throws {Error} When the configured feature lacks its dependency.
 */
export async function loadMastraPeer<T>(
  name: string,
  importer: () => Promise<T>,
): Promise<T> {
  try {
    return await importer();
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.includes(`Cannot find package '${name}'`)
    ) {
      throw new Error(`Missing optional Mastra peer. Run "pnpm add ${name}".`, {
        cause: error,
      });
    }
    throw error;
  }
}
