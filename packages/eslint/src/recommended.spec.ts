import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import tsParser from "@typescript-eslint/parser";
import { ESLint, Linter } from "eslint";

import nestBoot from "./index.js";
import recommended from "./recommended.js";
import { testFileLayout } from "./structure/test-file-layout.js";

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

  it("combines base rules, TypeScript type-aware config, test layout, and nestBoot.configs.recommended", () => {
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

    const testLayoutEntry = recommended.find(
      ({ name }) => name === "@nest-boot/eslint/recommended/test-layout",
    );
    expect(testLayoutEntry?.rules).toEqual({
      "test-layout/file-layout": "error",
    });

    const domainEntry = recommended.find(
      ({ name }) => name === "@nest-boot/eslint/recommended",
    );
    expect(domainEntry).toEqual(nestBoot.configs.recommended[0]);
  });

  it("enforces test file layout for JSX tests in the full recommended preset", async () => {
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

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: recommended,
      });

      const [validResult, invalidResult] = await eslint.lintFiles([
        join(cwd, "src/view.spec.jsx"),
        join(cwd, "src/orphan.spec.jsx"),
      ]);

      expect(validResult?.messages).toEqual([]);
      expect(invalidResult?.messages).toEqual([
        expect.objectContaining({
          ruleId: "test-layout/file-layout",
          messageId: "missingUnitImplementation",
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  describe("test-layout/file-layout rule", () => {
    const testLayoutConfig = [
      {
        files: ["**/*.{ts,tsx,mts,cts}"],
        languageOptions: { parser: tsParser },
      },
      ...recommended.filter(
        (entry) =>
          entry.name === "@nest-boot/eslint/recommended/ignores" ||
          entry.name === "@nest-boot/eslint/recommended/jsx-tests" ||
          entry.name === "@nest-boot/eslint/recommended/test-layout",
      ),
    ];

    it("ignores virtual filenames and non-test filenames", () => {
      const linter = new Linter();
      const directConfig = [
        {
          files: ["**/*.ts"],
          languageOptions: { parser: tsParser },
          plugins: {
            "test-layout": {
              rules: { "file-layout": testFileLayout as never },
            },
          },
          rules: { "test-layout/file-layout": "error" as const },
        },
      ];

      expect(linter.verify("export const ok = true;", directConfig)).toEqual(
        [],
      );
      expect(
        linter.verify("export const ok = true;", directConfig, {
          filename: "src/foo.ts",
        }),
      ).toEqual([]);
    });

    it("accepts co-located unit and type tests across TS, TSX, JS, and JSON stems", () => {
      const cwd = createTempDir();
      try {
        mkdirSync(join(cwd, "src"), { recursive: true });
        mkdirSync(join(cwd, "scripts"), { recursive: true });
        writeFileSync(join(cwd, "package.json"), "{}");
        writeFileSync(join(cwd, "src/service.ts"), "export const s = 1;");
        writeFileSync(
          join(cwd, "src/button.tsx"),
          "export const Button = () => null;",
        );
        writeFileSync(
          join(cwd, "src/hook.ts"),
          "export const useHook = () => 1;",
        );
        writeFileSync(join(cwd, "scripts/rule.mjs"), "export default {};");
        writeFileSync(join(cwd, "tsconfig.base.json"), "{}");

        const linter = new Linter({ cwd });
        const cases = [
          ["src/service.spec.ts", "export const ok: boolean = true;"],
          ["src/service.spec-d.ts", "export type Ok = string;"],
          ["src/button.spec.tsx", "export const view = <div />;"],
          ["src/button.spec-d.ts", "export type Props = { label?: string };"],
          ["src/hook.spec.tsx", "export const view = <div />;"],
          ["scripts/rule.spec.mjs", "export const ok = true;"],
          ["tsconfig.base.spec.ts", "export const ok: boolean = true;"],
        ] as const;

        for (const [relPath, source] of cases) {
          expect(
            linter.verify(source, testLayoutConfig, {
              filename: join(cwd, relPath),
            }),
            relPath,
          ).toEqual([]);
        }
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });

    it("accepts tests in test/integration/, test/e2e/, and non-spec test fixtures", () => {
      const cwd = createTempDir();
      try {
        mkdirSync(join(cwd, "test/integration"), { recursive: true });
        mkdirSync(join(cwd, "test/e2e"), { recursive: true });
        mkdirSync(join(cwd, "test/fixtures"), { recursive: true });
        writeFileSync(join(cwd, "package.json"), "{}");

        const linter = new Linter({ cwd });
        for (const relPath of [
          "test/integration/module.spec.ts",
          "test/integration/module.spec-d.ts",
          "test/e2e/app.spec.ts",
          "test/e2e/app.spec-d.ts",
          "test/setup.ts",
          "test/fixtures/helper.ts",
        ]) {
          expect(
            linter.verify("export {};", testLayoutConfig, {
              filename: join(cwd, relPath),
            }),
            relPath,
          ).toEqual([]);
        }
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });

    it("does not let test/ configs shadow the package root and handles cwd inside test/", () => {
      const cwd = createTempDir();
      try {
        mkdirSync(join(cwd, "test/fixtures/cli-app/src"), { recursive: true });
        mkdirSync(join(cwd, "test/integration"), { recursive: true });
        writeFileSync(join(cwd, "package.json"), "{}");
        writeFileSync(join(cwd, "test/tsconfig.json"), "{}");
        writeFileSync(join(cwd, "test/package.json"), "{}");
        writeFileSync(join(cwd, "test/helper.ts"), "export const h = 1;");
        writeFileSync(join(cwd, "test/fixtures/cli-app/package.json"), "{}");
        writeFileSync(
          join(cwd, "test/fixtures/cli-app/src/foo.ts"),
          "export const foo = 1;",
        );

        for (const lintCwd of [cwd, join(cwd, "test")]) {
          const linter = new Linter({ cwd: lintCwd });
          expect(
            linter.verify("export {};", testLayoutConfig, {
              filename: join(cwd, "test/integration/foo.spec.ts"),
            }),
          ).toEqual([]);
          expect(
            linter.verify("export {};", testLayoutConfig, {
              filename: join(cwd, "test/helper.spec.ts"),
            }),
          ).toEqual([
            expect.objectContaining({
              ruleId: "test-layout/file-layout",
              messageId: "testDirectory",
            }),
          ]);
          expect(
            linter.verify("export {};", testLayoutConfig, {
              filename: join(cwd, "test/fixtures/cli-app/src/foo.spec.ts"),
            }),
          ).toEqual([
            expect.objectContaining({
              ruleId: "test-layout/file-layout",
              messageId: "testDirectory",
            }),
          ]);
        }
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });

    it("resolves nested subprojects outside test/ and ignores boundaries/root-path", () => {
      const cwd = createTempDir();
      try {
        mkdirSync(join(cwd, "src/packages/shop/test/e2e"), { recursive: true });
        mkdirSync(join(cwd, "test/integration"), { recursive: true });
        writeFileSync(join(cwd, "package.json"), "{}");
        writeFileSync(join(cwd, "src/packages/shop/package.json"), "{}");

        const config = [
          { settings: { "boundaries/root-path": "./src" } },
          ...testLayoutConfig,
        ];
        const linter = new Linter({ cwd });

        expect(
          linter.verify("export {};", config, {
            filename: join(cwd, "test/integration/module.spec.ts"),
          }),
        ).toEqual([]);
        expect(
          linter.verify("export {};", config, {
            filename: join(cwd, "src/packages/shop/test/e2e/shop.spec.ts"),
          }),
        ).toEqual([]);
        expect(
          linter.verify("export {};", config, {
            filename: join(cwd, "src/packages/shop/test/bad.spec.ts"),
          }),
        ).toEqual([
          expect.objectContaining({
            ruleId: "test-layout/file-layout",
            messageId: "testDirectory",
          }),
        ]);
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });

    it("resolves files outside cwd using enclosing package.json or falls back to cwd", () => {
      const parentDir = createTempDir();
      const pkgDir = join(parentDir, "pkg");
      const otherCwd = join(parentDir, "other");
      const noMarkerDir = join(parentDir, "no-marker");
      try {
        mkdirSync(join(pkgDir, "test/integration"), { recursive: true });
        mkdirSync(otherCwd, { recursive: true });
        mkdirSync(join(noMarkerDir, "src"), { recursive: true });
        writeFileSync(join(pkgDir, "package.json"), "{}");
        writeFileSync(join(noMarkerDir, "src/a.ts"), "export const a = 1;");

        const runRule = (filename: string) => {
          const reported: string[] = [];
          const listeners = testFileLayout.create({
            cwd: otherCwd,
            physicalFilename: filename,
            report: (descriptor: { messageId: string }) => {
              reported.push(descriptor.messageId);
            },
          } as never);
          listeners.Program?.({} as never);
          return reported;
        };

        expect(runRule(join(pkgDir, "test/integration/ok.spec.ts"))).toEqual(
          [],
        );
        expect(runRule(join(noMarkerDir, "src/a.spec.ts"))).toEqual([]);
        expect(runRule(join(noMarkerDir, "src/orphan.spec.ts"))).toEqual([
          "missingUnitImplementation",
        ]);
      } finally {
        rmSync(parentDir, { recursive: true, force: true });
      }
    });

    it("supports standalone projects whose root directory is named test", () => {
      const rootDir = createTempDir();
      const testNamedRoot = join(rootDir, "test");
      try {
        mkdirSync(join(testNamedRoot, "src"), { recursive: true });
        writeFileSync(join(testNamedRoot, "src/app.ts"), "export const a = 1;");
        const linter = new Linter({ cwd: testNamedRoot });
        expect(
          linter.verify("export {};", testLayoutConfig, {
            filename: join(testNamedRoot, "src/app.spec.ts"),
          }),
        ).toEqual([]);
      } finally {
        rmSync(rootDir, { recursive: true, force: true });
      }
    });

    it.each([
      ["test/foo.spec.ts", "testDirectory"],
      ["test/unit/foo.spec.ts", "testDirectory"],
      ["test/foo.spec-d.ts", "typeTestDirectory"],
      ["src/foo.spec.ts", "missingUnitImplementation"],
      ["src/foo.spec-d.ts", "missingTypeTestImplementation"],
      ["src/foo.test.ts", "testSuffix"],
      ["test/e2e/foo.e2e-spec.ts", "e2eSpecSuffix"],
      ["src/foo.test-d.ts", "typeTestSuffix"],
      ["src/foo.type-test.ts", "typeTestSuffix"],
    ] as const)(
      "rejects invalid test layout for %s with %s",
      (relPath, messageId) => {
        const cwd = createTempDir();
        try {
          mkdirSync(join(cwd, "src"), { recursive: true });
          mkdirSync(join(cwd, "test/unit"), { recursive: true });
          mkdirSync(join(cwd, "test/e2e"), { recursive: true });
          writeFileSync(join(cwd, "package.json"), "{}");

          const linter = new Linter({ cwd });
          const messages = linter.verify("export {};", testLayoutConfig, {
            filename: join(cwd, relPath),
          });

          expect(messages).toEqual([
            expect.objectContaining({
              ruleId: "test-layout/file-layout",
              messageId,
            }),
          ]);
        } finally {
          rmSync(cwd, { recursive: true, force: true });
        }
      },
    );
  });
});
