import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ESLint, Linter } from "eslint";
import { describe, expect, it } from "vitest";
import rule from "./test-layout.mjs";

const testConfig = [
  {
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { client: { rules: { "test-layout": rule } } },
    rules: { "client/test-layout": "error" },
  },
];

describe("client/test-layout rule", () => {
  const createTempDir = () => mkdtempSync(join(tmpdir(), "client-layout-"));

  it("accepts co-located unit specs, web integration specs, Playwright specs, benchmarks, and helpers", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src/components"), { recursive: true });
      mkdirSync(join(cwd, "eslint"), { recursive: true });
      mkdirSync(join(cwd, "web/test/integration"), { recursive: true });
      mkdirSync(join(cwd, "web/test/fixtures"), { recursive: true });
      mkdirSync(join(cwd, "web/test/e2e/utils"), { recursive: true });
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
        ["web/test/integration/form.spec.jsx", "export const ok = true;"],
        [
          "web/test/integration/setup.js",
          'import { afterEach } from "vitest"; afterEach(() => {});',
        ],
        [
          "web/test/fixtures/helper.js",
          'import { it } from "vitest"; export function customIt(name, fn) { it(name, fn); }',
        ],
        [
          "web/test/e2e/utils/unique.js",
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
        ["web/test/e2e/auth.spec.ts", "export const ok = true;"],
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
    ["web/test/root.spec.jsx", "export const x = 1;", "testDirectory"],
    ["web/test/root.spec-d.js", "export const x = 1;", "typeTestDirectory"],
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
    ["web/test/e2e/auth.test.mjs", "export const x = 1;", "testSuffix"],
    ["web/test/e2e/modal.spec.tsx", "export const x = 1;", "e2eSpecSuffix"],
    ["web/test/e2e/auth.spec-d.js", "export const x = 1;", "typeTestDirectory"],
    ["web/test/e2e/foo.e2e-spec.mjs", "export const x = 1;", "e2eSpecSuffix"],
    ["src/foo.test-d.js", "export const x = 1;", "typeTestSuffix"],
    ["src/foo.type-test.js", "export const x = 1;", "typeTestSuffix"],
    [
      "src/misnamed.js",
      'import { describe } from "vitest"; describe("x", () => {});',
      "missingSpecSuffix",
    ],
    [
      "web/test/e2e/misnamed.mjs",
      'import { test } from "@playwright/test"; test("x", async () => {});',
      "missingSpecSuffix",
    ],
    [
      "web/test/e2e/suite-only.mjs",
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
      mkdirSync(join(cwd, "web/test/e2e"), { recursive: true });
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
});

describe("project ESLint configuration", () => {
  const eslint = new ESLint({ cwd: resolve(import.meta.dirname, "..") });

  it.each([
    ["web/components/api-key-owner-fields.tsx", "./ui/combobox"],
    ["web/components/query-feedback.tsx", "@/components/ui/alert"],
    [
      "web/components/thread-ui/message-scroller/index.tsx",
      "@/components/ui/message-scroller",
    ],
    ["web/test/integration/list.spec.tsx", "@web/components/ui/switch.js"],
  ])("blocks legacy UI imports in %s", async (filePath, source) => {
    const config = await eslint.calculateConfigForFile(filePath);
    const rules = {
      "no-restricted-imports": config.rules["no-restricted-imports"],
    };
    const linter = new Linter();
    expect(linter.verify(`import "${source}";`, { rules })).toContainEqual(
      expect.objectContaining({ ruleId: "no-restricted-imports" }),
    );
  });

  it.each([
    ["web/e2e/auth.spec.mjs", "testDirectory"],
    ["web/e2e/stale.test.mjs", "testSuffix"],
    ["web/e2e/stale.test.js", "testSuffix"],
    ["web/test/other/auth.spec.mjs", "testDirectory"],
    ["web/test/e2e/auth.spec.mjs", "e2eSpecSuffix"],
  ])("rejects %s in the actual project config", async (filePath, messageId) => {
    const [result] = await eslint.lintText("export const ok = true;\n", {
      filePath,
    });
    expect(result.messages).toContainEqual(
      expect.objectContaining({ ruleId: "client/test-layout", messageId }),
    );
  });

  it("enforces test-layout in the web app while ignoring generated directories", async () => {
    for (const ignoredPath of ["web/gql/graphql.ts", "dist/index.js"]) {
      expect(await eslint.isPathIgnored(ignoredPath), ignoredPath).toBe(true);
    }

    expect(await eslint.isPathIgnored("web/components/api-keys-page.tsx")).toBe(
      false,
    );
    const tsxConfig = await eslint.calculateConfigForFile(
      "web/components/api-keys-page.tsx",
    );
    expect(tsxConfig.rules["client/test-layout"]).toEqual([2]);

    const playwright = await eslint.calculateConfigForFile(
      "web/test/e2e/admin.spec.ts",
    );
    expect(playwright?.rules["client/test-layout"]).toEqual([2]);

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

  it.each([
    ["src/main.ts", 500],
    ["test/fixtures/auth.fixture.ts", 500],
    ["test/e2e/auth.spec.ts", 1000],
    ["web/app/page.tsx", 500],
    ["web/test/e2e/utils/start-e2e-backend.ts", 500],
    ["web/test/e2e/admin.spec.ts", 1000],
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
