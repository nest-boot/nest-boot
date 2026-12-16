import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { onTestFinished } from "vitest";

/**
 * Creates a temporary Start project inside this package so Node can resolve the runtime export.
 * @param source - Start source directory.
 * @param routes - Routes directory relative to the source directory.
 * @returns The project root and Start source directory.
 */
export async function createViteProject(source = "web", routes = "routes") {
  const root = await mkdtemp(join(import.meta.dirname, ".vite-"));
  vi.stubEnv("TSR_TMP_DIR", join(root, "tmp"));
  onTestFinished(async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
  });
  const directory = join(root, source);
  await mkdir(join(directory, routes), { recursive: true });
  await writeFile(
    join(directory, routes, "__root.tsx"),
    'import { createRootRoute } from "@tanstack/react-router"; export const Route = createRootRoute();',
  );
  await writeFile(
    join(directory, "router.ts"),
    "export function getRouter() {}",
  );
  return { root, directory };
}
