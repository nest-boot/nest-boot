import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { createTsNodeLoader } from "./create-ts-node-loader.util.js";

describe("createTsNodeLoader", () => {
  let cwd: string;

  beforeEach(() => {
    cwd = mkdtempSync(join(tmpdir(), "nest-boot-loader-"));
  });

  afterEach(() => {
    rmSync(cwd, { recursive: true, force: true });
  });

  /**
   * Writes a fixture file inside the temporary project.
   * @param relativePath - Path relative to `cwd`.
   * @param content - File contents.
   * @returns Absolute file path.
   */
  function write(relativePath: string, content: string): string {
    const target = join(cwd, relativePath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    return target;
  }

  it("applies default decorator settings without a tsconfig and resolves relative .ts ahead of .js", async () => {
    const cli = write(
      "src/cli.ts",
      "import { v } from './dep.js'; export { v };",
    );
    const depTs = write("src/dep.ts", "export const v: string = 'ts';");
    write("src/dep.js", "export const v = 'stale';");

    const loader = createTsNodeLoader();
    loader.initialize({
      cwd,
      projectSearchDir: join(cwd, "src"),
      transpileOnly: true,
      experimentalResolver: true,
      preferTsExts: true,
    });

    const nextResolve = vi.fn(async (specifier: string) => ({
      url: specifier.startsWith("file:")
        ? specifier
        : pathToFileURL(join(cwd, "src", specifier)).href,
      format: "module" as const,
      shortCircuit: true,
    }));

    const resolved = await loader.resolve(
      "./dep.js",
      {
        conditions: ["node", "import"],
        parentURL: pathToFileURL(cli).href,
      },
      nextResolve,
    );
    expect(resolved.url).toBe(pathToFileURL(depTs).href);

    // Bare specifiers and imports without a source parent delegate directly to Node.
    const bareNext = vi.fn(async (specifier: string) => ({
      url: `node:${specifier}`,
      format: "builtin" as const,
      shortCircuit: true,
    }));
    await loader.resolve(
      "fs",
      { conditions: ["node", "import"], parentURL: "" },
      bareNext,
    );
    expect(bareNext).toHaveBeenCalledOnce();
  });

  it("injects rootDir when omitted, transpiles TSX + paths aliases, and normalizes load errors", async () => {
    write(
      "tsconfig.json",
      JSON.stringify({
        compilerOptions: {
          module: "NodeNext",
          moduleResolution: "NodeNext",
          target: "ES2023",
          jsx: "react",
          jsxFactory: "h",
          paths: { "@/*": ["./src/*"] },
        },
        include: ["src/**/*.ts", "src/**/*.tsx"],
      }),
    );
    const cli = write("src/cli.ts", "export const ok = true;");
    const view = write(
      "src/view.tsx",
      "function h(_t: string, _p: unknown, c: string) { return c; }\nexport const el = <span>hi</span>;",
    );
    const broken = write("src/broken.ts", "export const bad: = 1;");

    const loader = createTsNodeLoader();
    loader.initialize({
      cwd,
      projectSearchDir: join(cwd, "src"),
      transpileOnly: true,
      experimentalResolver: true,
      preferTsExts: true,
    });

    const nextResolve = vi.fn(async (specifier: string) => ({
      url: specifier,
      format: "module" as const,
      shortCircuit: true,
    }));
    const aliased = await loader.resolve(
      "@/view.js",
      {
        conditions: ["node", "import"],
        parentURL: pathToFileURL(cli).href,
      },
      nextResolve,
    );
    expect(aliased.url).toBe(pathToFileURL(view).href);

    const defaultLoad = async (url: string) => ({
      source: readFileSync(fileURLToPath(url)),
      format: "module" as const,
      shortCircuit: true,
    });
    const loaded = await loader.load(
      pathToFileURL(view).href,
      { format: "module" },
      defaultLoad,
    );
    expect(String(loaded.source)).toContain('h("span"');

    await expect(
      loader.load(
        pathToFileURL(broken).href,
        { format: "module" },
        defaultLoad,
      ),
    ).rejects.toThrow(/TS1110/);

    await expect(
      loader.load("file:///non-error.js", { format: "module" }, () => {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- Verify non-Error passthrough.
        throw "raw-loader-failure";
      }),
    ).rejects.toBe("raw-loader-failure");
  });
});
