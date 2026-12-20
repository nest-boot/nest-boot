import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";

import { onTestFinished } from "vitest";

/** @returns An isolated backend project that can resolve the package's test dependencies. */
export async function createViteProject() {
  const root = await mkdtemp(join(import.meta.dirname, ".vite-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  return root;
}
