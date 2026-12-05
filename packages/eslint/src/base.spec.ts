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

  it("resolves the expected cascade across TypeScript sources, tests, test helpers, and JSX without Nest Boot rules", async () => {
    const [tsImpl, tsSpec, tsTest, tsHelper, jsxView] = await Promise.all([
      eslint.calculateConfigForFile("src/index.ts"),
      eslint.calculateConfigForFile("src/index.spec.ts"),
      eslint.calculateConfigForFile("src/index.test.ts"),
      eslint.calculateConfigForFile("test/helper.ts"),
      eslint.calculateConfigForFile("src/view.jsx"),
    ]);

    expect(tsImpl?.languageOptions?.parserOptions).toMatchObject({
      projectService: true,
    });
    expect(tsImpl?.rules).toMatchObject({
      curly: [2, "all"],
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
    expect(jsxView?.rules?.curly).toEqual([2, "all"]);
    expect(jsxView?.rules).not.toHaveProperty(
      "@typescript-eslint/require-await",
    );

    for (const resolved of [tsImpl, tsSpec, tsTest, tsHelper, jsxView]) {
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
});
