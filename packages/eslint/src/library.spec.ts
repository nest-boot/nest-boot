import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import tsParser from "@typescript-eslint/parser";
import { Linter } from "eslint";

import base from "./base.js";
import nestBoot from "./index.js";
import library from "./library.js";
import structure from "./library-structure-config.js";

describe("@nest-boot/eslint/library", () => {
  it("combines base, recommended and library structure presets in order", () => {
    expect(library).toEqual([
      ...base,
      ...nestBoot.configs.recommended,
      ...structure,
    ]);
  });
});

describe("library source layout", () => {
  const linter = new Linter();
  /**
   * @param filename - Source location in the consuming library.
   * @param source - TypeScript fixture.
   * @returns Rule identifiers emitted by the structure preset.
   */
  function problems(filename: string, source: string) {
    return linter
      .verify(
        source,
        [
          { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
          ...structure,
        ],
        { filename },
      )
      .map((error) => error.ruleId);
  }

  it.each([
    [
      "src/catalog.module.ts",
      'import { Module } from "@nestjs/common"; @Module({}) export class CatalogModule {}',
    ],
    ["src/catalog.module.spec-d.ts", "export {};"],
    ["src/domain/enums/status.enum.ts", "export enum Status { Open }"],
    ["src/domain/types/row-id.type.ts", "export type RowId = string"],
    ["src/domain/interfaces/record.interface.ts", "export interface Record {}"],
    [
      "src/domain/dtos/create-row.input.ts",
      'import { InputType as Input } from "@nest-boot/graphql"; @Input() export class CreateRowInput {}',
    ],
    [
      "src/domain/utils/create-input.util.ts",
      'import { InputType } from "@nest-boot/graphql"; export function createInput() { @InputType() class GeneratedInput {} return GeneratedInput; }',
    ],
    ["src/index.ts", 'export type { RowId } from "./types/row-id.type.js"'],
  ])("accepts %s", (file, code) => {
    expect(problems(file, code)).toEqual([]);
  });

  const builderImport =
    'import { ConfigurableModuleBuilder as Builder } from "@nestjs/common";';
  const build = (chain: string) =>
    `export const { ConfigurableModuleClass } = ${chain}.build();`;
  const definition = `${builderImport} ${build('new Builder().setClassMethodName("forRoot").setExtras({})')}`;

  it("requires a definition to have a same-name sibling module file", () => {
    const cwd = mkdtempSync(join(tmpdir(), "library-module-"));
    try {
      mkdirSync(join(cwd, "src", "nested"), { recursive: true });
      writeFileSync(join(cwd, "src", "other.module.ts"), "");
      writeFileSync(join(cwd, "src", "nested", "catalog.module.ts"), "");
      const filename = join(cwd, "src", "catalog.module-definition.ts");
      const lint = () =>
        new Linter({ cwd })
          .verify(definition, structure, { filename })
          .map((message) => message.ruleId);
      expect(lint()).toEqual(["library-structure/module-definition-sibling"]);
      writeFileSync(join(cwd, "src", "catalog.module.ts"), "");
      expect(lint()).toEqual([]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it.each([
    'export const TOKEN = Symbol("token");',
    'const TOKEN = Symbol("token");',
    'export { TOKEN } from "./catalog.constants.js";',
    'export * from "./catalog.constants.js";',
  ])(
    "rejects an independent declaration beside a valid builder: %s",
    (extra) => {
      expect(
        problems("src/catalog.module-definition.ts", `${definition} ${extra}`),
      ).toContain("library-structure/configurable-module");
    },
  );

  it.each([
    ["tokens alone", 'export const TOKEN = Symbol("token");'],
    [
      "the default register method",
      `${builderImport} ${build("new Builder()")}`,
    ],
    [
      "another configured method",
      `${builderImport} ${build('new Builder().setClassMethodName("register")')}`,
    ],
    [
      "an unrelated builder",
      build('new Builder().setClassMethodName("forRoot")'),
    ],
    [
      "an unrelated export",
      definition.replace("{ ConfigurableModuleClass }", "{ OPTIONS_TYPE }"),
    ],
  ])("rejects a module definition containing %s", (_, source) => {
    expect(problems("src/catalog.module-definition.ts", source)).toContain(
      "library-structure/configurable-module",
    );
  });

  it.each([
    ["", "static forFeature() {}", []],
    [
      "",
      "static forRoot() { return {}; }",
      ["library-structure/configurable-module"],
    ],
    [
      " extends OtherBase",
      "static forRoot() { return super.forRoot({}); }",
      ["library-structure/configurable-module"],
    ],
    [
      " extends Base",
      "static forRoot() { return {}; }",
      ["library-structure/configurable-module"],
    ],
    [
      " extends Base",
      "static forRootAsync() { return super.forRoot({}); }",
      ["library-structure/configurable-module"],
    ],
    [" extends Base", "static forRoot() { return super.forRoot({}); }", []],
    [
      " extends Base",
      "static forRootAsync(opts) { return super.forRootAsync(opts); }",
      [],
    ],
  ])("checks the generated base for %s %s", (heritage, method, expected) => {
    const source = `
      import { Module } from "@nestjs/common";
      import { ConfigurableModuleClass as Base } from "./catalog.module-definition.js";
      import { ConfigurableModuleClass as OtherBase } from "./other.module-definition.js";
      @Module({}) export class CatalogModule${heritage} { ${method} }
    `;
    expect(problems("src/catalog.module.ts", source)).toEqual(expected);
  });

  it.each([
    ["src/services/catalog.module.ts", "export {};", "no-restricted-syntax"],
    [
      "src/domain/src/catalog.module-definition.ts",
      "export {};",
      "no-restricted-syntax",
    ],
    ["src/domain/catalog.module.spec.ts", "export {};", "no-restricted-syntax"],
    [
      "src/domain/catalog.module-definition.spec-d.ts",
      "export {};",
      "no-restricted-syntax",
    ],
    [
      "src/domain/enums/misc.ts",
      "export const unrelated = 0",
      "check-file/filename-naming-convention",
    ],
    [
      "src/domain/utils/status.ts",
      "export enum Status { Open }",
      "library-structure/declarations",
    ],
    [
      "src/catalog.ts",
      "type RowId = string; export type { RowId as Identifier };",
      "library-structure/declarations",
    ],
    [
      "src/status.ts",
      "export enum Status { Open }",
      "library-structure/declarations",
    ],
    [
      "src/status.enum.ts",
      "export enum Status { Open }",
      "check-file/folder-match-with-fex",
    ],
    [
      "src/types/bundle.type.ts",
      "export type RowId = string",
      "library-structure/declarations",
    ],
    [
      "src/catalog.module.ts",
      "export interface Options {}",
      "library-structure/declarations",
    ],
    [
      "src/catalog.module.ts",
      "const build = () => 1",
      "library-structure/declarations",
    ],
    [
      "src/catalog.module.ts",
      "function build() { return 1 }",
      "library-structure/declarations",
    ],
    [
      "src/dtos/mixed.dto.ts",
      'import { ObjectType } from "@nest-boot/graphql"; @ObjectType() class Row {}',
      "library-structure/declarations",
    ],
    [
      "src/catalog.scheduler.ts",
      "export class CatalogScheduler {}",
      "check-file/folder-match-with-fex",
    ],
  ])("rejects a misplaced declaration in %s", (file, code, rule) => {
    expect(problems(file, code)).toContain(rule);
  });
});
