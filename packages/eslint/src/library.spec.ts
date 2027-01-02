import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import tsParser from "@typescript-eslint/parser";
import { Linter } from "eslint";

import { createCommonConfig } from "./common.js";
import library from "./library.js";
import structure from "./library-structure-config.js";

describe("@nest-boot/eslint/library", () => {
  it("inherits base, recommended plugin rules, and library structure rules in order", () => {
    expect(library).toEqual([...createCommonConfig("library"), ...structure]);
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
          // Project-backed import resolution is covered by the consumer E2E suite.
          { rules: { "library-structure/layer-dependencies": "off" } },
        ],
        { filename },
      )
      .map((error) => error.ruleId);
  }

  it.each([
    [
      "src/jobs/import-file.job.ts",
      'import { Job as Declare } from "@nest-boot/queue"; @Declare(FileQueue) export class ImportFileJob {}',
    ],
    [
      "src/queues/file.queue.ts",
      'import { Queue } from "@nest-boot/queue"; @Queue() export class FileQueue {}',
    ],
    [
      "src/catalog.module.ts",
      'import { Module } from "@nestjs/common"; @Module({}) export class CatalogModule {}',
    ],
    ["src/catalog.module.spec-d.ts", "export {};"],
    ["src/domain/enums/status.enum.ts", "export enum Status { Open }"],
    [
      "src/domain/embeddables/postal-address.embeddable.ts",
      'import { Embeddable } from "@mikro-orm/decorators/legacy"; import { ObjectType } from "@nest-boot/graphql"; @ObjectType() @Embeddable() export class PostalAddress {}',
    ],
    [
      "src/domain/repositories/catalog.repository.ts",
      "export class CatalogRepository {}",
    ],
    [
      "src/domain/services/catalog.service.ts",
      "function normalize() {} export class CatalogService {}",
    ],
    ["src/domain/types/row-id.type.ts", "export type RowId = string"],
    ["src/domain/interfaces/record.interface.ts", "export interface Record {}"],
    [
      "src/domain/dtos/row-create.input.ts",
      'import { InputType as Input } from "@nest-boot/graphql"; @Input() export class RowCreateInput {}',
    ],
    [
      "src/domain/utils/create-input.util.ts",
      'import { InputType } from "@nest-boot/graphql"; export function createInput() { @InputType() class GeneratedInput {} return GeneratedInput; }',
    ],
    [
      "src/domain/utils/format-id.util.ts",
      "export function formatId(id: string): string; export function formatId(id: string) { return id; }",
    ],
    [
      "src/domain/utils/format-id.util.ts",
      "const trim = (id: string) => id.trim(); export function formatId(id: string) { return trim(id); }",
    ],
    [
      "src/domain/utils/start-testing-s3-server.util.ts",
      "export function startTestingS3Server() {}",
    ],
    [
      "src/domain/interfaces/file-s3-options.interface.ts",
      "export interface FileS3Options {}",
    ],
    [
      "src/domain/decorators/object-type.decorator.ts",
      "export function ObjectType() { return (target: object) => target; }",
    ],
    [
      "src/domain/decorators/object-type.decorator.ts",
      "function bridge() {} export function ObjectType() { return (target: object) => target; }",
    ],
    [
      "src/domain/tools/base.tool.ts",
      "export function BaseTool() { return class GeneratedTool {}; }",
    ],
    [
      "src/domain/utils/index.ts",
      'export { formatId } from "./format-id.util.js"',
    ],
    ["src/domain/services/catalog.service.mutations.spec.ts", "export {};"],
    ["src/domain/services/catalog.service.type.spec-d.ts", "export {};"],
    ["src/domain/services/catalog.service.module.spec.ts", "export {};"],
    ["src/index.type.spec-d.ts", "export {};"],
    [
      "src/domain/example.spec.ts",
      "function helperOne() {} function helperTwo() {}",
    ],
    ["src/index.ts", 'export type { RowId } from "./types/row-id.type.js"'],
  ])("accepts %s", (file, code) => {
    expect(problems(file, code)).toEqual([]);
  });

  const builderImport =
    'import { ConfigurableModuleBuilder as Builder } from "@nest-boot/common";';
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
    [
      "src/queues/import-file.job.ts",
      "class ImportFileJob {}",
      "check-file/folder-match-with-fex",
    ],
    [
      "src/jobs/wrong.job.ts",
      'import { Job } from "@nest-boot/queue"; @Job(FileQueue) class ImportFileJob {}',
      "library-structure/declarations",
    ],
    [
      "src/object-type.decorator.ts",
      "export function ObjectType() {}",
      "check-file/folder-match-with-fex",
    ],
    [
      "src/decorators/object-type.decorator.ts",
      "export function bridge() {} export function ObjectType() {}",
      "library-structure/declarations",
    ],
    [
      "src/type.decorators.ts",
      "export function ObjectType() {}",
      "library-structure/declarations",
    ],
    [
      "src/domain/helper.ts",
      "const formatId = ((id: string) => id) satisfies Function;",
      "library-structure/declarations",
    ],
    [
      "src/domain/utils/format-id.util.ts",
      "export const id = 1;",
      "library-structure/declarations",
    ],
    [
      "src/domain/utils/format-id.util.ts",
      "function formatId() {}",
      "library-structure/declarations",
    ],
    [
      "src/domain/utils/format-id.util.ts",
      "function formatId() {} class Extra {}",
      "library-structure/declarations",
    ],
    [
      "src/domain/resolvers/misc.ts",
      "export const id = 1;",
      "check-file/filename-naming-convention",
    ],
    [
      "src/domain/wrong.ts",
      'import { Resolver as Resolve } from "@nest-boot/graphql"; @Resolve() class IssueResolver {}',
      "library-structure/declarations",
    ],
    [
      "src/domain/services/wrong.service.ts",
      "export class CatalogService {}",
      "library-structure/declarations",
    ],
    [
      "src/domain/utils/start-testing-s-3-server.util.ts",
      "export function startTestingS3Server() {}",
      "library-structure/declarations",
    ],
    [
      "src/domain/repositories/wrong.repository.ts",
      "export class CatalogRepository {}",
      "library-structure/declarations",
    ],
    [
      "src/domain/services/wrong.mutations.spec.ts",
      "export {};",
      "check-file/filename-naming-convention",
    ],
    [
      "src/repositories/wrong.ts",
      'import { Repository } from "@nest-boot/database"; @Repository(Catalog) export class CatalogRepository {}',
      "library-structure/declarations",
    ],
    [
      "src/wrong.ts",
      "export const Catalog = class {};",
      "library-structure/declarations",
    ],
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
      "src/domain/entities/postal-address.entity.ts",
      'import { Embeddable } from "@mikro-orm/decorators/legacy"; @Embeddable() export class PostalAddress {}',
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
