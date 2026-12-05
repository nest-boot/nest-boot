import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

import ts from "typescript";

import { matchesPathsPattern } from "./matches-paths-pattern.util.js";
import { resolvePathAlias } from "./resolve-path-alias.util.js";

describe("resolvePathAlias", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "nest-boot-alias-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  /**
   * Writes a fixture file inside the temporary root.
   * @param relativePath - Path relative to `root`.
   * @param content - File contents.
   */
  function write(
    relativePath: string,
    content = "export const ok = 1;\n",
  ): void {
    const target = join(root, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }

  it("matches exact and wildcard compilerOptions.paths patterns", () => {
    expect(matchesPathsPattern("@/foo", undefined)).toBe(false);
    expect(
      matchesPathsPattern("@exact", {
        "@exact": ["./src/exact.ts"],
        "@/*": ["./src/*"],
      }),
    ).toBe(true);
    expect(
      matchesPathsPattern("@/service.js", {
        "@/*": ["./src/*"],
      }),
    ).toBe(true);
    expect(
      matchesPathsPattern("other/pkg", {
        "@/*": ["./src/*"],
      }),
    ).toBe(false);
  });

  it("resolves source aliases, .d.ts runtime siblings, and ignores types-only or node_modules targets", () => {
    write("src/cli.ts");
    write("src/exact.ts");
    write("src/app/service.ts");
    write("src/app/legacy.d.ts", "export declare const legacy: string;\n");
    write("src/app/legacy.js", "export const legacy = 'ok';\n");
    write("src/app/types-only.d.ts", "export declare const ghost: string;\n");
    write(
      "node_modules/ext-pkg/index.d.ts",
      "export declare const ext: string;\n",
    );

    const containingFile = join(root, "src/cli.ts");
    const compilerOptions: ts.CompilerOptions = {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      pathsBasePath: root,
      paths: {
        "@exact": ["./src/exact.ts"],
        "@/*": ["./src/*"],
        "ext-pkg": ["./node_modules/ext-pkg/index.d.ts"],
      },
    };

    expect(
      resolvePathAlias("unmatched", containingFile, compilerOptions),
    ).toBeUndefined();
    expect(resolvePathAlias("@exact", containingFile, compilerOptions)).toBe(
      pathToFileURL(join(root, "src/exact.ts")).href,
    );
    expect(
      resolvePathAlias("@/app/service.js", containingFile, compilerOptions),
    ).toBe(pathToFileURL(join(root, "src/app/service.ts")).href);
    expect(
      resolvePathAlias("@/app/legacy.js", containingFile, compilerOptions),
    ).toBe(pathToFileURL(join(root, "src/app/legacy.js")).href);
    expect(
      resolvePathAlias("@/app/types-only.js", containingFile, compilerOptions),
    ).toBeUndefined();
    expect(
      resolvePathAlias("ext-pkg", containingFile, compilerOptions),
    ).toBeUndefined();
  });
});
