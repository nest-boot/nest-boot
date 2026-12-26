import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ESLint, Linter } from "eslint";
import { describe, expect, it } from "vitest";
import rule from "./test-layout.mjs";

const testConfig = [
  {
    files: ["**/*.{js,jsx,mjs,cjs}"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { client: { rules: { "test-layout": rule } } },
    rules: { "client/test-layout": "error" },
  },
];

describe("client/test-layout rule", () => {
  const createTempDir = () => mkdtempSync(join(tmpdir(), "client-layout-"));

  it("accepts co-located unit specs, test/integration, test/e2e, Playwright e2e specs, benchmarks, and helpers", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src/components"), { recursive: true });
      mkdirSync(join(cwd, "eslint"), { recursive: true });
      mkdirSync(join(cwd, "test/integration"), { recursive: true });
      mkdirSync(join(cwd, "test/fixtures"), { recursive: true });
      mkdirSync(join(cwd, "e2e/utils"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "src/components/button.jsx"),
        "export default null;",
      );
      writeFileSync(
        join(cwd, "eslint/card-structure.mjs"),
        "export default {};",
      );

      const linter = new Linter({ cwd });
      for (const [relPath, source] of [
        ["src/components/button.spec.jsx", "export const ok = true;"],
        ["src/components/button.variants.spec.jsx", "export const ok = true;"],
        ["eslint/card-structure.spec.mjs", "export const ok = true;"],
        ["test/integration/form.spec.jsx", "export const ok = true;"],
        [
          "test/integration/setup.js",
          'import { afterEach } from "vitest"; afterEach(() => {});',
        ],
        [
          "test/fixtures/helper.js",
          'import { it } from "vitest"; export function customIt(name, fn) { it(name, fn); }',
        ],
        [
          "e2e/utils/unique.js",
          'import { test } from "@playwright/test"; export function unique(p) { return p + test.info().parallelIndex; }',
        ],
        [
          "src/components/helper.js",
          "function test() { return 1; } test(); export const helper = true;",
        ],
        [
          "src/perf.bench.js",
          'import { bench, describe } from "vitest"; describe("perf", () => { bench("fast", () => {}); });',
        ],
        [
          "src/perf.benchmark.js",
          'import { bench } from "vitest"; bench("fast", () => {});',
        ],
        [
          "src/bench-only.js",
          'import { bench } from "vitest"; bench("fast", () => {});',
        ],
        ["e2e/auth.spec.mjs", "export const ok = true;"],
      ]) {
        expect(
          linter.verify(source, testConfig, {
            filename: join(cwd, relPath),
          }),
          relPath,
        ).toEqual([]);
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it.each([
    ["test/root.spec.jsx", "export const x = 1;", "testDirectory"],
    ["test/root.spec-d.js", "export const x = 1;", "typeTestDirectory"],
    ["src/orphan.spec.jsx", "export const x = 1;", "missingUnitImplementation"],
    [
      "src/button.a.b.spec.jsx",
      "export const x = 1;",
      "missingUnitImplementation",
    ],
    [
      "src/button.Variants.spec.jsx",
      "export const x = 1;",
      "missingUnitImplementation",
    ],
    [
      "src/button.a_b.spec.jsx",
      "export const x = 1;",
      "missingUnitImplementation",
    ],
    [
      "src/orphan.spec-d.js",
      "export const x = 1;",
      "missingTypeTestImplementation",
    ],
    ["src/foo.test.jsx", "export const x = 1;", "testSuffix"],
    ["e2e/auth.test.mjs", "export const x = 1;", "testSuffix"],
    [
      "e2e/auth.spec-d.js",
      "export const x = 1;",
      "missingTypeTestImplementation",
    ],
    ["test/e2e/foo.e2e-spec.mjs", "export const x = 1;", "e2eSpecSuffix"],
    ["src/foo.test-d.js", "export const x = 1;", "typeTestSuffix"],
    ["src/foo.type-test.js", "export const x = 1;", "typeTestSuffix"],
    [
      "src/misnamed.js",
      'import { describe } from "vitest"; describe("x", () => {});',
      "missingSpecSuffix",
    ],
    [
      "e2e/misnamed.mjs",
      'import { test } from "@playwright/test"; test("x", async () => {});',
      "missingSpecSuffix",
    ],
    [
      "e2e/suite-only.mjs",
      'import { test } from "@playwright/test"; test.describe("auth", () => { test("login", async () => {}); });',
      "missingSpecSuffix",
    ],
    [
      "src/table-each.js",
      'import { describe } from "vitest"; describe.each`a\n${1}`("x", () => {});',
      "missingSpecSuffix",
    ],
    [
      "src/type-only.js",
      'import { expectTypeOf } from "vitest"; expectTypeOf(1);',
      "missingTypeTestSuffix",
    ],
  ])("rejects %s with %s", (relPath, source, messageId) => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      mkdirSync(join(cwd, "test/e2e"), { recursive: true });
      mkdirSync(join(cwd, "e2e"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(join(cwd, "src/button.jsx"), "export default null;");

      const linter = new Linter({ cwd });
      expect(
        linter.verify(source, testConfig, {
          filename: join(cwd, relPath),
        }),
      ).toEqual([
        expect.objectContaining({
          ruleId: "client/test-layout",
          messageId,
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("enforces test-layout in the web app while ignoring generated/vendor directories", async () => {
    const clientRoot = resolve(dirname(import.meta.filename), "..");
    const eslint = new ESLint({
      cwd: clientRoot,
    });

    for (const ignoredPath of [
      "web/gql/graphql.ts",
      "web/components/ui/button.tsx",
      "dist/index.js",
    ]) {
      expect(await eslint.isPathIgnored(ignoredPath), ignoredPath).toBe(true);
    }

    expect(await eslint.isPathIgnored("web/components/api-keys-page.tsx")).toBe(
      false,
    );
    const tsxConfig = await eslint.calculateConfigForFile(
      "web/components/api-keys-page.tsx",
    );
    expect(tsxConfig.rules["client/test-layout"]).toEqual([2]);

    const [mjsResult] = await eslint.lintText("export const orphan = true;\n", {
      filePath: "eslint/orphan.spec.mjs",
    });
    expect(mjsResult.messages, "eslint/orphan.spec.mjs").toEqual([
      expect.objectContaining({
        ruleId: "client/test-layout",
        messageId: "missingUnitImplementation",
      }),
    ]);
  });
});

describe("project file line limits", () => {
  const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "..") });
  it.each([
    ["src/main.ts", 500],
    ["test/fixtures/auth.fixture.ts", 500],
    ["test/e2e/auth.spec.ts", 1000],
    ["web/app/page.tsx", 500],
    ["web/e2e/utils/start-e2e-backend.ts", 500],
    ["web/e2e/admin.spec.ts", 1000],
    ["web/hooks/use-resource-navigation.search.spec.tsx", 1000],
    ["eslint/test-layout.mjs", 500],
    ["eslint/test-layout.spec.mjs", 1000],
  ])("applies the shared limit to %s", async (path, max) => {
    const config = await eslint.calculateConfigForFile(path);
    expect(config?.rules?.["max-lines"]).toEqual([
      2,
      { max, skipBlankLines: true, skipComments: true },
    ]);
  });
});
