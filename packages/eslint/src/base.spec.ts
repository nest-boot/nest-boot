import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ESLint } from "eslint";

import base from "./base.js";

describe("@nest-boot/eslint/base", () => {
  const eslint = new ESLint({
    overrideConfigFile: true,
    overrideConfig: base,
  });

  it("ignores build output and coverage reports at the project root", async () => {
    expect(await eslint.isPathIgnored("dist/nested/index.js")).toBe(true);
    expect(await eslint.isPathIgnored("coverage/lcov-report/index.js")).toBe(
      true,
    );
    expect(await eslint.isPathIgnored("src/coverage/index.ts")).toBe(false);
  });

  it("recognizes JSX component references and reports unassigned variables", async () => {
    const [result] = await eslint.lintText(
      [
        'import Panel from "./panel.js";',
        "",
        "let title;",
        "export const view = <Panel title={title} />;",
      ].join("\n"),
      { filePath: "src/view.jsx" },
    );

    expect(result.messages).toEqual([
      expect.objectContaining({ ruleId: "no-unassigned-vars", line: 3 }),
    ]);
  });

  it("resolves the expected cascade across TypeScript sources, tests, test helpers, and JSX without Nest Boot rules", async () => {
    const [tsImpl, tsSpec, tsTest, tsHelper, jsSpec, jsHelper, jsxView] =
      await Promise.all([
        eslint.calculateConfigForFile("src/index.ts"),
        eslint.calculateConfigForFile("src/index.spec.ts"),
        eslint.calculateConfigForFile("src/index.test.ts"),
        eslint.calculateConfigForFile("test/helper.ts"),
        eslint.calculateConfigForFile("src/index.spec.js"),
        eslint.calculateConfigForFile("test/helper.js"),
        eslint.calculateConfigForFile("src/view.jsx"),
      ]);

    expect(tsImpl?.languageOptions?.parserOptions).toMatchObject({
      projectService: true,
    });
    expect(tsImpl?.rules).toMatchObject({
      curly: [2, "all"],
      "max-lines": [2, { max: 500, skipBlankLines: true, skipComments: true }],
      "simple-import-sort/exports": [2],
      "simple-import-sort/imports": [2],
      "jsdoc/check-tag-names": expect.arrayContaining([2]),
      "jsdoc/no-types": expect.arrayContaining([2]),
      "@typescript-eslint/no-explicit-any": [0],
      "@typescript-eslint/require-await": [2],
      "@typescript-eslint/return-await": [2, "always"],
      "@typescript-eslint/unbound-method": expect.arrayContaining([2]),
    });

    for (const testConfig of [tsSpec, tsTest, tsHelper]) {
      expect(testConfig?.languageOptions?.parserOptions).toMatchObject({
        projectService: true,
      });
      expect(testConfig?.rules).toMatchObject({
        "@typescript-eslint/require-await": [0],
        "@typescript-eslint/unbound-method": [0],
      });
    }

    expect(jsxView?.languageOptions?.parserOptions).toMatchObject({
      ecmaFeatures: { jsx: true },
    });
    expect(jsxView?.languageOptions?.parserOptions).not.toHaveProperty(
      "projectService",
    );
    expect(jsxView?.rules).toMatchObject({
      curly: [2, "all"],
      "max-lines": [2, { max: 500, skipBlankLines: true, skipComments: true }],
    });
    expect(jsxView?.rules).not.toHaveProperty(
      "@typescript-eslint/require-await",
    );

    for (const resolved of [
      tsImpl,
      tsSpec,
      tsTest,
      tsHelper,
      jsSpec,
      jsHelper,
      jsxView,
    ]) {
      const nestBootPlugins = Object.keys(resolved?.plugins ?? {}).filter(
        (name) => name === "nest-boot" || name.startsWith("@nest-boot/"),
      );
      const nestBootRules = Object.keys(resolved?.rules ?? {}).filter(
        (name) =>
          name.startsWith("nest-boot/") || name.startsWith("@nest-boot/"),
      );
      expect(nestBootPlugins).toEqual([]);
      expect(nestBootRules).toEqual([]);
    }
  });

  it.each([
    ["test/e2e/users.spec.ts", 1000],
    ["test/setup.ts", 500],
    ["test/helper.js", 500],
    ["src/index.spec.js", 1000],
    ["src/index.test.ts", 1000],
    ["test/fixtures/foo.fixture.ts", 500],
    ["web/e2e/utils/start-e2e-backend.ts", 500],
    ["web/panel.test.tsx", 1000],
    ["web/panel.spec.helpers.tsx", 500],
    ["src/check.spec-d.ts", 1000],
    ["src/check.test-d.mts", 1000],
    ["test/bootstrap.cjs", 500],
    ["web/render.spec.jsx", 1000],
    ["web/layout.tsx", 500],
  ])("limits %s to %i code lines", async (file, max) => {
    const config = await eslint.calculateConfigForFile(file);
    expect(config?.rules?.["max-lines"]).toEqual([
      2,
      { max, skipBlankLines: true, skipComments: true },
    ]);
  });

  it("enforces max-lines at 500 for sources and 1000 for test cases while skipping blanks and comments", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "nest-boot-base-"));
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      mkdirSync(join(cwd, "test"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({ include: ["src/**/*.ts", "test/**/*.ts"] }),
      );

      const makeLines = (count: number) =>
        Array.from(
          { length: count },
          (_, index) => `export const v${index} = ${index};`,
        ).join("\n") + "\n";

      writeFileSync(
        join(cwd, "src/within-limit.ts"),
        `${Array.from({ length: 50 }, () => "// comment\n").join("")}${makeLines(500)}`,
      );
      writeFileSync(join(cwd, "src/over-limit.ts"), makeLines(501));
      writeFileSync(join(cwd, "src/within-limit.spec.ts"), makeLines(1000));
      writeFileSync(join(cwd, "test/fixture.ts"), makeLines(501));
      writeFileSync(join(cwd, "src/over-limit.spec.mjs"), makeLines(1001));

      const dirEslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: base,
      });

      const [withinSrc, overSrc, withinSpec, overFixture, overJsSpec] =
        await dirEslint.lintFiles([
          join(cwd, "src/within-limit.ts"),
          join(cwd, "src/over-limit.ts"),
          join(cwd, "src/within-limit.spec.ts"),
          join(cwd, "test/fixture.ts"),
          join(cwd, "src/over-limit.spec.mjs"),
        ]);

      expect(withinSrc?.messages).toEqual([]);
      expect(overSrc?.messages).toEqual([
        expect.objectContaining({ ruleId: "max-lines", severity: 2 }),
      ]);
      expect(withinSpec?.messages).toEqual([]);
      expect(overFixture?.messages).toEqual([
        expect.objectContaining({ ruleId: "max-lines", severity: 2 }),
      ]);
      expect(overJsSpec?.messages).toEqual([
        expect.objectContaining({ ruleId: "max-lines", severity: 2 }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
