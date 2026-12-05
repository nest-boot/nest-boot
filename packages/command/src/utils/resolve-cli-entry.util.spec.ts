import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { resolveCliEntry } from "./resolve-cli-entry.util.js";

describe("resolveCliEntry", () => {
  let cwd: string;

  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "nest-boot-entry-"));
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });

  /**
   * Writes a fixture file inside the temporary working directory.
   * @param relativePath - Path relative to `cwd`.
   */
  function touch(relativePath: string): void {
    const target = join(cwd, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, "export {};\n");
  }

  it("prefers src/cli.ts in development and dist/cli.js in production", () => {
    touch("src/cli.ts");
    touch("dist/cli.js");
    expect(resolveCliEntry(cwd, false)).toBe(join(cwd, "src/cli.ts"));
    expect(resolveCliEntry(cwd, true)).toBe(join(cwd, "dist/cli.js"));
  });

  it("falls back to the remaining candidate when only one entry exists", () => {
    touch("dist/cli.js");
    expect(resolveCliEntry(cwd, false)).toBe(join(cwd, "dist/cli.js"));
  });

  it("ignores non-file entries and throws when no entry file exists", () => {
    mkdirSync(join(cwd, "src/cli.ts"), { recursive: true });
    expect(() => resolveCliEntry(cwd, false)).toThrow("CLI entry not found");
  });
});
