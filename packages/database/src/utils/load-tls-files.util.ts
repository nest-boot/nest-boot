import { readFile } from "node:fs/promises";

/**
 * Returns tLS options containing loaded file contents, or undefined when none are configured.
 * @param files - TLS file paths paired with their driver option names.
 * @returns TLS options containing loaded file contents, or undefined when none are configured.
 */
export async function loadTlsFiles(
  files: readonly (readonly [unknown, string])[],
): Promise<Record<string, unknown> | undefined> {
  const ssl: Record<string, unknown> = {};
  let hasTlsFile = false;

  for (const [path, sslKey] of files) {
    if (typeof path === "string" && path) {
      ssl[sslKey] = await readFile(path, "utf8");
      hasTlsFile = true;
    }
  }

  return hasTlsFile ? ssl : undefined;
}
