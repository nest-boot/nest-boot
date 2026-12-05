import { ESLint } from "eslint";

import base from "./base.js";

describe("@nest-boot/eslint/base", () => {
  it("ignores build output and coverage reports at the project root", async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: base,
    });

    expect(await eslint.isPathIgnored("dist/nested/index.js")).toBe(true);
    expect(await eslint.isPathIgnored("coverage/lcov-report/index.js")).toBe(
      true,
    );
    expect(await eslint.isPathIgnored("src/coverage/index.ts")).toBe(false);
  });

  it("enables type-aware parsing, JSX parsing, and external base rules without Nest Boot rules", () => {
    const baseEntry = base.find(
      (entry) => entry.name === "@nest-boot/eslint/base",
    );
    expect(baseEntry?.rules).toMatchObject({
      curly: ["error", "all"],
      "simple-import-sort/exports": "error",
      "simple-import-sort/imports": "error",
    });

    const typescriptEntry = base.find(
      (entry) => entry.name === "@nest-boot/eslint/base/typescript",
    );
    expect(typescriptEntry?.files).toEqual(["**/*.{ts,tsx,mts,cts}"]);
    expect(typescriptEntry?.languageOptions?.parserOptions).toMatchObject({
      projectService: true,
    });
    expect(typescriptEntry?.rules).toMatchObject({
      "@typescript-eslint/no-empty-function": [
        "error",
        { allow: ["constructors"] },
      ],
      "@typescript-eslint/no-explicit-any": "off",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/restrict-plus-operands": "error",
      "@typescript-eslint/restrict-template-expressions": [
        "error",
        {
          allowAny: false,
          allowArray: false,
          allowBoolean: false,
          allowNever: false,
          allowNullish: false,
          allowNumber: true,
          allowRegExp: false,
        },
      ],
      "@typescript-eslint/return-await": ["error", "always"],
    });

    const tsTestsEntry = base.find(
      ({ name }) => name === "@nest-boot/eslint/base/typescript-tests",
    );
    expect(tsTestsEntry?.files).toEqual([
      "**/test/**/*.{ts,tsx,mts,cts}",
      "**/*.{spec,spec-d,test,test-d}.{ts,tsx,mts,cts}",
    ]);
    expect(tsTestsEntry?.rules).toEqual({
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/unbound-method": "off",
    });

    const jsxEntry = base.find(
      ({ name }) => name === "@nest-boot/eslint/base/jsx",
    );
    expect(jsxEntry?.files).toEqual(["**/*.jsx"]);
    expect(jsxEntry?.languageOptions).toEqual({
      parserOptions: { ecmaFeatures: { jsx: true } },
    });

    const nestBootEntries = base.flatMap((entry) => [
      ...Object.keys(entry.plugins ?? {}).filter(
        (name) => name === "nest-boot" || name.startsWith("@nest-boot/"),
      ),
      ...Object.keys(entry.rules ?? {}).filter(
        (name) =>
          name.startsWith("nest-boot/") || name.startsWith("@nest-boot/"),
      ),
    ]);
    expect(nestBootEntries).toEqual([]);
  });
});
