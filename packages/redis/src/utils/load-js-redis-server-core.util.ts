/**
 * Dynamically loads `js-redis-server/core` with an actionable error when absent.
 * @param importer - Optional module loader override for testing.
 * @returns Loaded `js-redis-server/core` module namespace.
 */
export async function loadJsRedisServerCore(
  importer: () => Promise<typeof import("js-redis-server/core")> = () =>
    import("js-redis-server/core"),
): Promise<typeof import("js-redis-server/core")> {
  try {
    return await importer();
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.includes("js-redis-server")
    ) {
      throw new Error(
        'In-memory Redis requires the optional "js-redis-server" peer dependency. Install it with: pnpm add -D js-redis-server',
        { cause: error },
      );
    }
    throw error;
  }
}
