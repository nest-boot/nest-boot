import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import tsParser from "@typescript-eslint/parser";
import { TSESLint } from "@typescript-eslint/utils";

import testLayout, { type TestLayoutOptions } from "./test-layout.js";

const createTempDir = () => mkdtempSync(join(tmpdir(), "nest-boot-layout-"));

/**
 * Builds a minimal flat configuration enabling only `nest-boot/test-layout`.
 * @param options - Rule options for `nest-boot/test-layout`.
 * @returns Flat configuration array for `Linter.verify`.
 */
function buildConfig(
  options?: TestLayoutOptions,
): TSESLint.FlatConfig.ConfigArray {
  return [
    {
      files: ["**/*.{ts,tsx,mts,cts}"],
      languageOptions: { parser: tsParser },
    },
    {
      files: ["**/*.jsx"],
      languageOptions: {
        parserOptions: { ecmaFeatures: { jsx: true } },
      },
    },
    {
      files: ["**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}"],
      plugins: {
        "nest-boot": {
          rules: { "test-layout": testLayout },
        },
      },
      rules: {
        "nest-boot/test-layout": options ? ["error", options] : "error",
      },
    },
  ];
}

describe("nest-boot/test-layout", () => {
  const defaultConfig = buildConfig();

  it("ignores virtual filenames, declaration files, and ordinary implementation files", () => {
    const linter = new TSESLint.Linter();
    const virtualConfig: TSESLint.FlatConfig.ConfigArray = [
      {
        plugins: {
          "nest-boot": {
            rules: { "test-layout": testLayout },
          },
        },
        rules: { "nest-boot/test-layout": "error" },
      },
    ];

    expect(linter.verify("export const ok = true;", virtualConfig)).toEqual([]);
    expect(
      testLayout.create({
        cwd: process.cwd(),
        physicalFilename: "<text>",
        options: [{}],
      } as never),
    ).toEqual({});
    expect(
      linter.verify("declare const fn: () => void; fn();", defaultConfig, {
        filename: "src/foo.ts",
      }),
    ).toEqual([]);
    expect(
      linter.verify(
        'import { expectTypeOf } from "vitest"; describe("x", () => { expectTypeOf(1); });',
        defaultConfig,
        { filename: "src/ambient.d.ts" },
      ),
    ).toEqual([]);
  });

  it("accepts co-located unit and type tests across TS, TSX, JS, JSX, and JSON stems", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      mkdirSync(join(cwd, "scripts"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(join(cwd, "src/service.ts"), "export const s = 1;");
      writeFileSync(join(cwd, "src/foo.ts"), "export const foo = 1;");
      writeFileSync(
        join(cwd, "src/foo.service.ts"),
        "export class FooService {}",
      );
      writeFileSync(join(cwd, ".eslintrc.js"), "export default [];");
      writeFileSync(
        join(cwd, "src/button.tsx"),
        "export const Button = () => null;",
      );
      writeFileSync(
        join(cwd, "src/view.jsx"),
        "export function View() { return <div />; }",
      );
      writeFileSync(join(cwd, "scripts/rule.mjs"), "export default {};");
      writeFileSync(join(cwd, "tsconfig.base.json"), "{}");

      const linter = new TSESLint.Linter({ cwd });
      const cases = [
        ["src/service.spec.ts", "export const ok: boolean = true;"],
        ["src/service.spec-d.ts", "export type Ok = string;"],
        ["src/foo.read.spec.ts", "export const ok: boolean = true;"],
        ["src/foo.read-edge.spec.ts", "export const ok: boolean = true;"],
        ["src/foo.types.spec-d.ts", "export type Ok = string;"],
        ["src/foo.service.read.spec.ts", "export const ok: boolean = true;"],
        [".eslintrc.rules.spec.js", "export const ok = true;"],
        ["src/button.spec.tsx", "export const view = <div />;"],
        ["src/button.spec-d.ts", "export type Props = { label?: string };"],
        ["src/view.spec.jsx", "export const view = <div />;"],
        ["scripts/rule.spec.mjs", "export const ok = true;"],
        ["tsconfig.base.spec.ts", "export const ok: boolean = true;"],
      ] as const;

      for (const [relPath, source] of cases) {
        expect(
          linter.verify(source, defaultConfig, {
            filename: join(cwd, relPath),
          }),
          relPath,
        ).toEqual([]);
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("accepts tests in test/integration/, test/e2e/, and fixtures using hooks or helper wrappers", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "test/integration"), { recursive: true });
      mkdirSync(join(cwd, "test/e2e"), { recursive: true });
      mkdirSync(join(cwd, "test/fixtures"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");

      const linter = new TSESLint.Linter({ cwd });
      const cases = [
        ["test/integration/module.spec.ts", "export {};"],
        ["test/integration/module.spec-d.ts", "export {};"],
        ["test/e2e/app.spec.ts", "export {};"],
        ["test/e2e/app.spec-d.ts", "export {};"],
        [
          "test/setup.ts",
          'import { afterEach } from "vitest"; afterEach(() => {});',
        ],
        [
          "test/fixtures/helper.ts",
          'import { it as baseIt } from "vitest"; export function customIt(name: string, fn: () => void) { baseIt(name, fn); }',
        ],
        [
          "test/fixtures/non-vitest.ts",
          'import { test } from "other-pkg"; test(); import { it } from "vitest"; it.extend({}); it["only"]; const helperArrow = () => { it("x", () => {}); }; function localDescribe() {} localDescribe(); const expectTypeOf = () => {}; expectTypeOf(); const make = () => () => {}; make()(); const tag = () => () => {}; tag`raw`();',
        ],
        [
          "src/perf.bench.ts",
          'import { bench, describe } from "vitest"; describe("perf", () => { bench("fast", () => {}); });',
        ],
        [
          "src/perf.benchmark.ts",
          'import { bench } from "vitest"; bench("fast", () => {});',
        ],
        [
          "src/bench-only.ts",
          'import { bench } from "vitest"; bench("fast", () => {});',
        ],
      ] as const;

      for (const [relPath, source] of cases) {
        expect(
          linter.verify(source, defaultConfig, {
            filename: join(cwd, relPath),
          }),
          relPath,
        ).toEqual([]);
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("supports configurable testDirectories options with one, two, or three items", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "test/unit"), { recursive: true });
      mkdirSync(join(cwd, "test/e2e"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");

      const linter = new TSESLint.Linter({ cwd });

      const oneDir = buildConfig({ testDirectories: ["e2e"] });
      expect(
        linter.verify("export {};", oneDir, {
          filename: join(cwd, "test/integration/a.spec.ts"),
        }),
      ).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "testDirectory",
          message: "Place tests under test/ in test/e2e/.",
        }),
      ]);
      expect(
        linter.verify("export {};", oneDir, {
          filename: join(cwd, "test/e2e/a.spec.ts"),
        }),
      ).toEqual([]);

      const threeDirs = buildConfig({
        testDirectories: ["unit", "integration", "e2e"],
      });
      expect(
        linter.verify("export {};", threeDirs, {
          filename: join(cwd, "test/smoke/a.spec.ts"),
        }),
      ).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "testDirectory",
          message:
            "Place tests under test/ in test/unit/, test/integration/, or test/e2e/.",
        }),
      ]);
      expect(
        linter.verify("export {};", threeDirs, {
          filename: join(cwd, "test/unit/a.spec.ts"),
        }),
      ).toEqual([]);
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
        const linter = new TSESLint.Linter({ cwd: lintCwd });
        expect(
          linter.verify("export {};", defaultConfig, {
            filename: join(cwd, "test/integration/foo.spec.ts"),
          }),
        ).toEqual([]);
        expect(
          linter.verify("export {};", defaultConfig, {
            filename: join(cwd, "test/helper.spec.ts"),
          }),
        ).toEqual([
          expect.objectContaining({
            ruleId: "nest-boot/test-layout",
            messageId: "testDirectory",
          }),
        ]);
        expect(
          linter.verify("export {};", defaultConfig, {
            filename: join(cwd, "test/fixtures/cli-app/src/foo.spec.ts"),
          }),
        ).toEqual([
          expect.objectContaining({
            ruleId: "nest-boot/test-layout",
            messageId: "testDirectory",
          }),
        ]);
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("resolves nested subprojects outside test/ and supports standalone test-named roots", () => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src/packages/shop/test/e2e"), { recursive: true });
      mkdirSync(join(cwd, "test/integration"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(join(cwd, "src/packages/shop/package.json"), "{}");

      const linter = new TSESLint.Linter({ cwd });
      expect(
        linter.verify("export {};", defaultConfig, {
          filename: join(cwd, "test/integration/module.spec.ts"),
        }),
      ).toEqual([]);
      expect(
        linter.verify("export {};", defaultConfig, {
          filename: join(cwd, "src/packages/shop/test/e2e/shop.spec.ts"),
        }),
      ).toEqual([]);
      expect(
        linter.verify("export {};", defaultConfig, {
          filename: join(cwd, "src/packages/shop/test/bad.spec.ts"),
        }),
      ).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "testDirectory",
        }),
      ]);

      const standaloneParent = createTempDir();
      const testNamedRoot = join(standaloneParent, "test");
      try {
        mkdirSync(join(testNamedRoot, "src"), { recursive: true });
        writeFileSync(join(testNamedRoot, "src/app.ts"), "export const a = 1;");
        const standaloneLinter = new TSESLint.Linter({ cwd: testNamedRoot });
        expect(
          standaloneLinter.verify("export {};", defaultConfig, {
            filename: join(testNamedRoot, "src/app.spec.ts"),
          }),
        ).toEqual([]);
      } finally {
        rmSync(standaloneParent, { recursive: true, force: true });
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("resolves files outside cwd via package.json or falls back to cwd", () => {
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
        const listeners = testLayout.create({
          cwd: otherCwd,
          physicalFilename: filename,
          options: [{}],
          report: (descriptor: { messageId: string }) => {
            reported.push(descriptor.messageId);
          },
        } as never);
        listeners.Program?.({} as never);
        return reported;
      };

      expect(runRule(join(pkgDir, "test/integration/ok.spec.ts"))).toEqual([]);
      expect(runRule(join(noMarkerDir, "src/a.spec.ts"))).toEqual([]);
      expect(runRule(join(noMarkerDir, "src/orphan.spec.ts"))).toEqual([
        "missingUnitImplementation",
      ]);
    } finally {
      rmSync(parentDir, { recursive: true, force: true });
    }
  });

  it.each([
    ["test/foo.spec.ts", "export {};", "testDirectory"],
    ["test/unit/foo.spec.ts", "export {};", "testDirectory"],
    ["test/foo.spec-d.ts", "export {};", "typeTestDirectory"],
    ["src/foo.spec.ts", "export {};", "missingUnitImplementation"],
    ["src/foo..spec.ts", "export {};", "missingUnitImplementation"],
    ["src/missing.read.spec.ts", "export {};", "missingUnitImplementation"],
    ["src/impl.read.edge.spec.ts", "export {};", "missingUnitImplementation"],
    ["src/impl.ReadEdge.spec.ts", "export {};", "missingUnitImplementation"],
    ["src/impl.read_edge.spec.ts", "export {};", "missingUnitImplementation"],
    [
      "src/impl.read.edge.spec-d.ts",
      "export {};",
      "missingTypeTestImplementation",
    ],
    ["src/foo.spec-d.ts", "export {};", "missingTypeTestImplementation"],
    ["src/foo.test.ts", "export {};", "testSuffix"],
    ["test/e2e/foo.e2e-spec.ts", "export {};", "e2eSpecSuffix"],
    ["src/foo.test-d.ts", "export {};", "typeTestSuffix"],
    ["src/foo.type-test.ts", "export {};", "typeTestSuffix"],
    [
      "src/foo.ts",
      'describe("suite", () => { it("works", () => {}); expectTypeOf(1); });',
      "missingSpecSuffix",
    ],
    [
      "test/integration/foo.ts",
      'import { it as spec } from "vitest"; spec.only("works", () => {});',
      "missingSpecSuffix",
    ],
    [
      "src/foo.ts",
      'import * as vitest from "vitest"; vitest.describe.each([1])("x", () => {});',
      "missingSpecSuffix",
    ],
    [
      "src/foo.ts",
      'import { test } from "vitest"; test.skipIf(false)("x", () => {});',
      "missingSpecSuffix",
    ],
    [
      "src/foo.ts",
      'import { test } from "vitest"; test.each`a\n${1}`("x", () => {});',
      "missingSpecSuffix",
    ],
    [
      "src/types.ts",
      'import { expectTypeOf as check } from "vitest"; check<string>(); check<number>();',
      "missingTypeTestSuffix",
    ],
    [
      "src/types.ts",
      'import { assertType } from "vitest"; assertType<string>("ok");',
      "missingTypeTestSuffix",
    ],
  ] as const)("rejects %s with %s", (relPath, source, messageId) => {
    const cwd = createTempDir();
    try {
      mkdirSync(join(cwd, "src"), { recursive: true });
      mkdirSync(join(cwd, "test/unit"), { recursive: true });
      mkdirSync(join(cwd, "test/integration"), { recursive: true });
      mkdirSync(join(cwd, "test/e2e"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(join(cwd, "src/impl.ts"), "export const impl = 1;");

      const linter = new TSESLint.Linter({ cwd });
      const messages = linter.verify(source, defaultConfig, {
        filename: join(cwd, relPath),
      });

      expect(messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId,
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
