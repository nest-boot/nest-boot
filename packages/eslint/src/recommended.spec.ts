import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { ESLint } from "eslint";

import nestBoot from "./index.js";
import recommended from "./recommended.js";

describe("@nest-boot/eslint/recommended", () => {
  const createTempDir = () => mkdtempSync(join(tmpdir(), "nest-boot-rec-"));

  it("ignores build output and coverage reports at the project root", async () => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: recommended,
    });

    expect(await eslint.isPathIgnored("dist/nested/index.js")).toBe(true);
    expect(await eslint.isPathIgnored("coverage/lcov-report/index.js")).toBe(
      true,
    );
    expect(await eslint.isPathIgnored("src/coverage/index.ts")).toBe(false);
  });

  it("combines base rules, TypeScript type-aware config, JSX test layout, and nestBoot.configs.recommended", () => {
    const baseEntry = recommended.find(
      (entry) => entry.name === "@nest-boot/eslint/recommended/base",
    );
    expect(baseEntry?.rules).toMatchObject({
      curly: ["error", "all"],
      "simple-import-sort/exports": "error",
      "simple-import-sort/imports": "error",
    });

    const typescriptEntry = recommended.find(
      (entry) => entry.name === "@nest-boot/eslint/recommended/typescript",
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

    const tsTestsEntry = recommended.find(
      ({ name }) => name === "@nest-boot/eslint/recommended/typescript-tests",
    );
    expect(tsTestsEntry?.files).toEqual([
      "**/test/**/*.{ts,tsx,mts,cts}",
      "**/*.{spec,spec-d}.{ts,tsx,mts,cts}",
    ]);
    expect(tsTestsEntry?.rules).toEqual({
      "@typescript-eslint/require-await": "off",
      "@typescript-eslint/unbound-method": "off",
    });

    const jsxEntry = recommended.find(
      ({ name }) => name === "@nest-boot/eslint/recommended/jsx",
    );
    expect(jsxEntry?.files).toEqual(["**/*.jsx"]);
    expect(jsxEntry?.languageOptions).toEqual({
      parserOptions: { ecmaFeatures: { jsx: true } },
    });

    const jsTestLayoutEntry = recommended.find(
      ({ name }) =>
        name === "@nest-boot/eslint/recommended/javascript-test-layout",
    );
    expect(jsTestLayoutEntry?.files).toEqual(["**/*.{js,jsx,mjs,cjs}"]);
    expect(jsTestLayoutEntry?.rules).toEqual({
      "nest-boot/test-layout": "error",
    });

    const domainEntry = recommended.find(
      ({ name }) => name === "@nest-boot/eslint/recommended",
    );
    expect(domainEntry).toEqual(nestBoot.configs.recommended[0]);
  });

  it("enforces nest-boot/test-layout for JSX tests and misnamed JS test modules in the full recommended preset", async () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "src/view.jsx"),
        "export function View() { return <div />; }\n",
      );
      writeFileSync(
        join(cwd, "src/view.spec.jsx"),
        "import { View } from './view.jsx';\nexport const view = [<div />, View];\n",
      );
      writeFileSync(
        join(cwd, "src/orphan.spec.jsx"),
        "export const view = <div />;\n",
      );
      writeFileSync(
        join(cwd, "src/misnamed.mjs"),
        'import { describe } from "vitest";\ndescribe("x", () => {});\n',
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: recommended,
      });

      const [validResult, orphanResult, misnamedResult] =
        await eslint.lintFiles([
          join(cwd, "src/view.spec.jsx"),
          join(cwd, "src/orphan.spec.jsx"),
          join(cwd, "src/misnamed.mjs"),
        ]);

      expect(validResult?.messages).toEqual([]);
      expect(orphanResult?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "missingUnitImplementation",
        }),
      ]);
      expect(misnamedResult?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "missingSpecSuffix",
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
