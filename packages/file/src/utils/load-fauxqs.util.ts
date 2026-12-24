/**
 * Dynamically loads `fauxqs` with an actionable error when the optional peer is absent.
 * @param importer - Optional module loader override for testing.
 * @returns Loaded `fauxqs` module namespace.
 */
export async function loadFauxqs(
  importer: () => Promise<typeof import("fauxqs")> = () => import("fauxqs"),
): Promise<typeof import("fauxqs")> {
  try {
    return await importer();
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.includes("fauxqs")
    ) {
      throw new Error(
        'Testing S3 storage requires the optional "fauxqs" peer dependency. Install it with: pnpm add -D fauxqs',
        { cause: error },
      );
    }
    throw error;
  }
}
