import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

import nestBoot from "@nest-boot/eslint";
import app from "@nest-boot/eslint/app";
import base from "@nest-boot/eslint/base";
import eslintPlugin from "@nest-boot/eslint/eslint-plugin";
import library from "@nest-boot/eslint/library";
import tsParser from "@typescript-eslint/parser";
import { ESLint } from "eslint";

describe("eslint config consumer integration", () => {
  let fixtureDirectory: string;

  beforeEach(async () => {
    fixtureDirectory = await mkdtemp(join(process.cwd(), ".eslint-e2e-"));
    await Promise.all([
      writeFile(
        join(fixtureDirectory, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      ),
      writeFile(
        join(fixtureDirectory, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            target: "ES2023",
          },
          include: ["*.ts"],
        }),
      ),
    ]);
  });

  afterEach(async () => {
    await rm(fixtureDirectory, { force: true, recursive: true });
  });

  it("checks a consuming project when ESLint runs from its parent directory", async () => {
    const catalog = "src/app/catalog";
    const orders = "src/app/orders";
    const scope = "node_modules/@nest-boot";
    await Promise.all(
      [
        catalog,
        `${catalog}/services`,
        `${catalog}/repositories`,
        orders,
        `${orders}/dtos`,
        `${orders}/controllers`,
        `${orders}/repositories`,
        `${orders}/schedulers`,
        "scripts",
        scope,
      ].map(async (directory) => {
        await mkdir(join(fixtureDirectory, directory), { recursive: true });
      }),
    );
    await symlink(
      process.cwd(),
      join(fixtureDirectory, scope, "eslint"),
      "junction",
    );
    await Promise.all(
      Object.entries({
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            paths: { "@/*": ["./src/*"] },
          },
          include: ["src"],
        }),
        [`${catalog}/price.ts`]: "export const price = 42;\n",
        [`${catalog}/valid.ts`]:
          'export { price as catalogPrice } from "./price.js";\n',
        [`${catalog}/wrong-alias.ts`]:
          'export { price as catalogPrice } from "@/app/catalog/price.js";\n',
        [`${catalog}/index.ts`]: "export {};\n",
        [`${orders}/valid.ts`]:
          'export { price as orderPrice } from "@/app/catalog/price.js";\n',
        [`${orders}/wrong-relative.ts`]:
          'export { price as orderPrice } from "../catalog/price.js";\n',
        [`${catalog}/cycle.ts`]:
          'import "@/app/orders/cycle.js";\n\nexport const catalogCycle = true;\n',
        [`${orders}/cycle.ts`]:
          'export { catalogCycle as orderCycle } from "@/app/catalog/cycle.js";\n',
        [`${catalog}/type-only.ts`]:
          'export { orderRecord } from "@/app/orders/type-only.js";\n\nexport interface CatalogRecord { id: string }\n',
        [`${catalog}/runtime-reexport.ts`]:
          'export * from "@/app/orders/other.js";\n',
        [`${orders}/other.ts`]: 'export const orderStatus = "new";\n',
        [`${orders}/type-only.ts`]:
          'import type { CatalogRecord } from "@/app/catalog/type-only.js";\n\nexport const orderRecord: CatalogRecord = { id: "order" };\n',
        [`${catalog}/type-reexport.ts`]:
          'export type * from "@/app/orders/type-reexport.js";\nexport type { OrderId as TypeId } from "@/app/orders/type-reexport.js";\nexport { type OrderId as InlineId } from "@/app/orders/type-reexport.js";\n\nexport const catalogId = "catalog";\n',
        [`${orders}/type-reexport.ts`]:
          'import { catalogId } from "@/app/catalog/type-reexport.js";\n\nexport type OrderId = typeof catalogId;\n',
        [`${catalog}/services/catalog.service.ts`]:
          "export class CatalogService {}\n",
        [`${catalog}/repositories/catalog.repository.ts`]:
          "export class CatalogRepository {}\n",
        [`${orders}/repositories/order.repository.ts`]:
          'import { CatalogService } from "@/app/catalog/services/catalog.service.js";\n\nexport class OrderRepository { readonly catalog?: CatalogService; }\n',
        [`${orders}/controllers/order.controller.ts`]:
          'import { CatalogRepository } from "@/app/catalog/repositories/catalog.repository.js";\n\nexport class OrderController { constructor(readonly catalogRepository: CatalogRepository) {} }\n',
        [`${orders}/reader.ts`]:
          'export { CatalogService as CatalogReader } from "@/app/catalog/services/catalog.service.js";\n',
        [`${orders}/dtos/order.dto.ts`]:
          'import type { CatalogReader } from "../reader.js";\n\nexport class OrderDto { readonly catalog?: CatalogReader; }\n',
        [`${orders}/dtos/direct.dto.ts`]:
          'import type { CatalogService } from "@/app/catalog/services/catalog.service.js";\n\nexport class DirectDto { readonly catalog?: CatalogService; }\n',
        [`${orders}/dtos/external.dto.ts`]:
          'import type { Missing } from "unresolved-fixture";\n\nexport class ExternalDto { readonly catalog?: Missing; }\n',
        [`${orders}/schedulers/order.scheduler.ts`]:
          'export class OrderScheduler { async run() { return await import("@mikro-orm/core"); } }\n',
        "scripts/sync.mjs": "export const sync = true;\n",
      }).map(async ([filename, content]) => {
        await writeFile(join(fixtureDirectory, filename), content);
      }),
    );

    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `
        import app from '@nest-boot/eslint/app';
        import library from '@nest-boot/eslint/library';
        import { ESLint } from 'eslint';
        import { relative } from 'node:path';
        const cwd = process.cwd();
        process.chdir('..');
        for (const preset of [app, library]) {
          const eslint = new ESLint({ cwd, overrideConfig: preset, overrideConfigFile: true });
          const results = await eslint.lintFiles(['src/**/*.ts', 'scripts/*.mjs']);
          console.log(JSON.stringify(Object.fromEntries(
            results.map(({ filePath, messages }) =>
              [relative(cwd, filePath), messages.map(({ ruleId }) => ruleId)],
            ),
          )));
        }
      `,
      ],
      { cwd: fixtureDirectory },
    );
    const [appResults, libraryResults] = stdout
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, string[]>);

    expect(appResults).toEqual({
      [`${catalog}/price.ts`]: [],
      [`${catalog}/valid.ts`]: [],
      [`${catalog}/wrong-alias.ts`]: ["app-structure/dependencies"],
      [`${catalog}/index.ts`]: ["check-file/no-index"],
      [`${orders}/valid.ts`]: [],
      [`${orders}/wrong-relative.ts`]: ["app-structure/dependencies"],
      [`${catalog}/cycle.ts`]: ["app-structure/no-runtime-cycle"],
      [`${orders}/cycle.ts`]: ["app-structure/no-runtime-cycle"],
      [`${catalog}/type-only.ts`]: [],
      [`${catalog}/runtime-reexport.ts`]: [],
      [`${orders}/other.ts`]: [],
      [`${orders}/type-only.ts`]: [],
      [`${catalog}/type-reexport.ts`]: [],
      [`${orders}/type-reexport.ts`]: [],
      [`${catalog}/services/catalog.service.ts`]: [],
      [`${catalog}/repositories/catalog.repository.ts`]: [],
      [`${orders}/repositories/order.repository.ts`]: [
        "app-structure/dependencies",
      ],
      [`${orders}/controllers/order.controller.ts`]: [
        "app-structure/dependencies",
      ],
      [`${orders}/reader.ts`]: [],
      [`${orders}/dtos/order.dto.ts`]: [
        "app-structure/reexported-dependencies",
      ],
      [`${orders}/dtos/direct.dto.ts`]: ["app-structure/dependencies"],
      [`${orders}/dtos/external.dto.ts`]: [],
      [`${orders}/schedulers/order.scheduler.ts`]: ["no-restricted-syntax"],
      "scripts/sync.mjs": [],
    });
    const expectedLibrary = Object.fromEntries(
      Object.keys(appResults ?? {}).map((file) => [file, [] as string[]]),
    );
    expectedLibrary[`${catalog}/type-only.ts`] = [
      "library-structure/declarations",
    ];
    expectedLibrary[`${orders}/type-reexport.ts`] = [
      "library-structure/declarations",
    ];
    expectedLibrary[`${orders}/dtos/order.dto.ts`] = [
      "library-structure/layer-dependencies",
    ];
    expectedLibrary[`${orders}/dtos/direct.dto.ts`] = [
      "library-structure/layer-dependencies",
    ];
    expectedLibrary[`${orders}/repositories/order.repository.ts`] = [
      "library-structure/layer-dependencies",
    ];
    expectedLibrary[`${orders}/controllers/order.controller.ts`] = [
      "library-structure/layer-dependencies",
    ];
    expectedLibrary[`${orders}/schedulers/order.scheduler.ts`] = [
      "no-restricted-syntax",
    ];
    for (const domain of [catalog, orders]) {
      expectedLibrary[`${domain}/cycle.ts`] = [
        "library-structure/no-runtime-cycle",
      ];
    }
    expect(libraryResults).toEqual(expectedLibrary);
  });

  it.each([
    ["app-structure", app, "app-structure/reexported-dependencies"],
    ["library-structure", library, "library-structure/layer-dependencies"],
  ] as const)(
    "resolves nested project cycles and layer dependencies for %s",
    async (namespace, preset, layerRule) => {
      const basePath = "src/packages/shop";
      const project = join(fixtureDirectory, basePath);
      const catalog = "src/app/catalog";
      const orders = "src/app/orders";
      const sources = {
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            paths: { "@/*": ["./src/*"] },
          },
          include: ["src/**/*.ts"],
        }),
        [`${catalog}/left.ts`]:
          'export { right } from "@/app/orders/right.js"; export const left = 1;',
        [`${orders}/right.ts`]:
          'export { left } from "@/app/catalog/left.js"; export const right = 2;',
        [`${catalog}/services/catalog.service.ts`]:
          "export class CatalogService {}",
        [`${catalog}/repositories/catalog.repository.ts`]:
          "export class CatalogRepository {}",
        [`${catalog}/safe.ts`]: "export interface Safe {}",
        [`${catalog}/mixed.ts`]:
          'export { CatalogRepository } from "./repositories/catalog.repository.js"; export { CatalogService } from "./services/catalog.service.js"; export type { Safe } from "./safe.js"; export * as loop from "./barrel.js";',
        [`${catalog}/barrel.ts`]: 'export * as entries from "./mixed.js";',
        [`${orders}/entities/order.entity-schema.ts`]: [
          'import { entries } from "@/app/catalog/barrel.js";',
          "void import(`@/app/catalog/services/catalog.service.js`);",
          "void import(`@/app/catalog/barrel.js`);",
          "void import(`@/app/catalog/safe.js`);",
        ].join("\n"),
        [`${orders}/controllers/order.controller.ts`]: [
          'import { entries } from "@/app/catalog/barrel.js";',
          'import { CatalogRepository } from "@/app/catalog/repositories/catalog.repository.js";',
          "export class OrderController {",
          "  readonly direct?: CatalogRepository;",
          "  readonly indirect?: typeof entries.CatalogRepository;",
          "}",
        ].join("\n"),
        [`${orders}/repositories/order.repository.ts`]: [
          'import { entries } from "@/app/catalog/barrel.js";',
          'import { CatalogService } from "@/app/catalog/services/catalog.service.js";',
          "export class OrderRepository {",
          "  readonly direct?: CatalogService;",
          "  readonly indirect?: typeof entries.CatalogService;",
          "}",
        ].join("\n"),
        [`${orders}/dtos/order.dto.ts`]: [
          'import { entries } from "@/app/catalog/barrel.js";',
          'import type allEntries = require("@/app/catalog/mixed.js");',
          "export class OrderDto {",
          '  direct?: import("@/app/catalog/services/catalog.service.js").CatalogService;',
          '  indirect?: import("@/app/catalog/mixed.js").CatalogService;',
          '  nested?: import("@/app/catalog/barrel.js").entries.CatalogService;',
          '  safe?: import("@/app/catalog/mixed.js").Safe;',
          '  all?: typeof import("@/app/catalog/barrel.js");',
          '  allowedNested?: import("@/app/catalog/barrel.js").entries.Safe;',
          "}",
        ].join("\n"),
      };
      for (const [name, source] of Object.entries(sources)) {
        const filename = join(project, name);
        await mkdir(dirname(filename), { recursive: true });
        await writeFile(filename, source);
      }
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfigFile: true,
        overrideConfig: preset.map((config) => ({ ...config, basePath })),
      });
      const [cycle] = await eslint.lintFiles([
        join(project, catalog, "left.ts"),
      ]);
      expect(cycle?.messages.map(({ ruleId }) => ruleId)).toContain(
        `${namespace}/no-runtime-cycle`,
      );
      const [dto] = await eslint.lintFiles([
        join(project, orders, "dtos/order.dto.ts"),
      ]);
      expect(
        dto?.messages
          .filter(({ ruleId }) => ruleId === layerRule)
          .map(({ line }) => line),
      ).toEqual([1, 2, 4, 5, 6, 8]);
      const [schema] = await eslint.lintFiles([
        join(project, orders, "entities/order.entity-schema.ts"),
      ]);
      expect(
        schema?.messages
          .filter(
            ({ ruleId }) =>
              ruleId === layerRule || ruleId === "app-structure/dependencies",
          )
          .map(({ line }) => line),
      ).toEqual([1, 2, 3]);
      if (namespace === "app-structure") {
        const [controller] = await eslint.lintFiles([
          join(project, orders, "controllers/order.controller.ts"),
        ]);
        expect(
          controller?.messages
            .filter(
              ({ ruleId }) =>
                ruleId === layerRule || ruleId === "app-structure/dependencies",
            )
            .map(({ line }) => line),
        ).toEqual([1, 2]);
      }
      const [repository] = await eslint.lintFiles([
        join(project, orders, "repositories/order.repository.ts"),
      ]);
      expect(
        repository?.messages
          .filter(
            ({ ruleId }) =>
              ruleId === layerRule || ruleId === "app-structure/dependencies",
          )
          .map(({ line }) => line),
      ).toEqual([1, 2]);
    },
  );

  it.each([
    ["@nest-boot/eslint/app", app],
    ["@nest-boot/eslint/library", library],
    ["@nest-boot/eslint/eslint-plugin", eslintPlugin],
  ])(
    "enforces TypeScript, JSDoc, Nest Boot plugin, and test-layout rules under %s",
    async (_presetName, preset) => {
      await Promise.all(
        ["src/utils", "test/integration", "test/e2e"].map(async (directory) => {
          await mkdir(join(fixtureDirectory, directory), { recursive: true });
        }),
      );

      const graphqlDefiniteCode = `import { Field, ObjectType } from "@nestjs/graphql";\n\n@ObjectType()\nexport class Book {\n  @Field()\n  title: string;\n}\n`;
      const entityDefiniteCode = `import { Entity, Property } from "@mikro-orm/decorators/legacy";\n@Entity()\nexport class Book {\n  @Property()\n  title: string;\n}\n`;
      const processorCode = `import { Processor as Consume } from "@nest-boot/queue";\nclass EmailJob {}\n@Consume(EmailJob)\nexport class EmailProcessor {}\n`;

      const files: Record<string, string> = {
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            target: "ES2023",
          },
          include: ["*.ts", "src/**/*.ts", "test/**/*.ts"],
        }),
        "valid.ts": "export const answer = 42;\n",
        "invalid.ts": "const unusedValue = 42;\nexport {};\n",
        "documented.ts": `/**\n * Returns the supplied value unchanged.\n * @template T - The value type.\n * @param value - The value to return.\n * @returns The original value.\n */\nexport function identity<T>(value: T): T {\n  return value;\n}\n`,
        "invalid-docs.ts": [
          `/**\n * Returns value.\n * @typeParam T - The value type.\n * @returns The original value.\n */\nexport function badTypeParam<T>(value: T): T {\n  return value;\n}`,
          `/**\n * Returns value.\n * @param {T} value - The value to return.\n * @returns The original value.\n */\nexport function badTypedParam<T>(value: T): T {\n  return value;\n}`,
          `/**\n * Returns value.\n * @param other - The value to return.\n * @returns The original value.\n */\nexport function badParamName<T>(value: T): T {\n  return value;\n}`,
          `/**\n * Returns value.\n * @param value - The value to return.\n * @throws When the value is invalid.\n * @returns The original value.\n */\nexport function badThrows<T>(value: T): T {\n  return value;\n}`,
        ].join("\n\n"),
        "graphql-book.ts": graphqlDefiniteCode,
        "suppressed-graphql-book.ts": `/* eslint-disable nest-boot/graphql-field-definite-assignment */\n${graphqlDefiniteCode}`,
        "suppressed-graphql-description.ts": `/* eslint-disable nest-boot/graphql-require-description */\n${graphqlDefiniteCode}`,
        "entity-book.ts": entityDefiniteCode,
        "suppressed-entity-book.ts": `/* eslint-disable nest-boot/database-entity-property-definite-assignment */\n${entityDefiniteCode}`,
        "processor.ts": processorCode,
        "wrong-processor.ts": processorCode.replace(
          "class EmailProcessor",
          "class SmsProcessor",
        ),
        "resolver.ts": 'export { Query } from "@nest-boot/graphql";\n',
        "upstream-resolver.ts": 'export { Query } from "@nestjs/graphql";\n',
        "src/utils/foo.util.ts":
          "export function foo(): number {\n  return 1;\n}\n",
        "src/utils/foo.util.spec.ts": "export const validUnit = true;\n",
        "src/utils/foo.util.spec-d.ts": "export type ValidType = string;\n",
        "src/utils/foo.util.read.spec.ts":
          "export const validUnitSplit = true;\n",
        "src/utils/foo.util.types.spec-d.ts":
          "export type ValidTypeSplit = string;\n",
        "src/over-limit.ts":
          Array.from(
            { length: 501 },
            (_, i) => `export const item${i} = ${i};`,
          ).join("\n") + "\n",
        "test/e2e/large.spec.ts":
          Array.from(
            { length: 800 },
            (_, i) => `export const case${i} = ${i};`,
          ).join("\n") + "\n",
        "test/integration/bar.spec.ts":
          "export const validIntegration = true;\n",
        "test/e2e/baz.spec.ts": "export const validE2e = true;\n",
        "test/e2e/graphql-fixture.spec.ts":
          'import { Field, ObjectType } from "@nest-boot/graphql";\n\n@ObjectType()\nexport class FixtureBook {\n  @Field(() => String)\n  title!: string;\n}\n',
        "test/foo.spec.ts": "export const invalidTestDir = true;\n",
        "src/orphan.spec.ts": "export const orphanSpec = true;\n",
        "src/foo.test.ts": "export const wrongSuffix = true;\n",
        "test/e2e/foo.e2e-spec.ts": "export const wrongE2eSuffix = true;\n",
        "src/foo.test-d.ts": "export type WrongTypeSuffix = string;\n",
        "src/misnamed.ts":
          'import { describe } from "vitest";\ndescribe("misnamed", () => {});\n',
      };

      await Promise.all(
        Object.entries(files).map(async ([relativePath, content]) => {
          await writeFile(join(fixtureDirectory, relativePath), content);
        }),
      );

      const lintTargets = Object.keys(files).filter(
        (key) => key !== "tsconfig.json" && key !== "src/utils/foo.util.ts",
      );
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const results = await eslint.lintFiles(
        lintTargets.map((target) => join(fixtureDirectory, target)),
      );
      const byFile = new Map(
        results.map((result) => [result.filePath, result]),
      );
      const getResult = (relativePath: string) =>
        byFile.get(join(fixtureDirectory, relativePath));

      for (const cleanFile of [
        "valid.ts",
        "documented.ts",
        "processor.ts",
        "resolver.ts",
        "src/utils/foo.util.spec.ts",
        "src/utils/foo.util.spec-d.ts",
        "src/utils/foo.util.read.spec.ts",
        "src/utils/foo.util.types.spec-d.ts",
        "test/e2e/large.spec.ts",
        "test/integration/bar.spec.ts",
        "test/e2e/baz.spec.ts",
        "test/e2e/graphql-fixture.spec.ts",
      ]) {
        expect(getResult(cleanFile)?.messages, cleanFile).toEqual([]);
      }

      expect(getResult("src/over-limit.ts")?.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "max-lines",
          severity: 2,
        }),
      );

      expect(getResult("invalid.ts")?.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "@typescript-eslint/no-unused-vars",
          severity: 2,
        }),
      );

      for (const ruleId of [
        "jsdoc/check-tag-names",
        "jsdoc/no-types",
        "jsdoc/check-param-names",
        "jsdoc/require-throws-type",
      ]) {
        expect(getResult("invalid-docs.ts")?.messages).toContainEqual(
          expect.objectContaining({ ruleId, severity: 2 }),
        );
      }

      for (const [reportedFile, suppressedFile, ruleId] of [
        [
          "graphql-book.ts",
          "suppressed-graphql-book.ts",
          "nest-boot/graphql-field-definite-assignment",
        ],
        [
          "graphql-book.ts",
          "suppressed-graphql-description.ts",
          "nest-boot/graphql-require-description",
        ],
        [
          "entity-book.ts",
          "suppressed-entity-book.ts",
          "nest-boot/database-entity-property-definite-assignment",
        ],
      ] as const) {
        expect(getResult(reportedFile)?.messages).toContainEqual(
          expect.objectContaining({ ruleId, severity: 2 }),
        );
        expect(getResult(suppressedFile)?.messages).not.toContainEqual(
          expect.objectContaining({ ruleId }),
        );
        expect(getResult(suppressedFile)?.suppressedMessages).toContainEqual(
          expect.objectContaining({ ruleId, severity: 2 }),
        );
      }

      expect(
        getResult("wrong-processor.ts")?.messages.filter(
          (message) => message.ruleId === "nest-boot/queue-processor-name",
        ),
      ).toEqual([
        expect.objectContaining({
          severity: 2,
          message: 'Processor for "EmailJob" must be named "EmailProcessor".',
        }),
      ]);

      expect(getResult("upstream-resolver.ts")?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/graphql-no-direct-nestjs-import",
          severity: 2,
        }),
      ]);

      for (const invalidLayoutFile of [
        "test/foo.spec.ts",
        "src/orphan.spec.ts",
        "src/foo.test.ts",
        "test/e2e/foo.e2e-spec.ts",
        "src/foo.test-d.ts",
        "src/misnamed.ts",
      ]) {
        expect(
          getResult(invalidLayoutFile)?.messages,
          invalidLayoutFile,
        ).toContainEqual(
          expect.objectContaining({
            ruleId: "nest-boot/test-layout",
            severity: 2,
          }),
        );
      }
    },
  );

  it("applies only Nest Boot custom rules when using nestBoot.configs.recommended", async () => {
    const file = join(fixtureDirectory, "custom-only.ts");
    await writeFile(
      file,
      `import { Query } from "@nestjs/graphql";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
const unusedValue = 42;
/** @param {string} name */
@Entity()
export class Book {
  @Property()
  title: string;
}
export { Query };
`,
    );
    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfig: [
        {
          files: ["**/*.ts"],
          languageOptions: {
            parser: tsParser,
            parserOptions: { projectService: true },
          },
        },
        ...nestBoot.configs.recommended,
      ],
      overrideConfigFile: true,
    });

    const results = await eslint.lintFiles([file]);
    const ruleIds = results[0]?.messages.map((message) => message.ruleId) ?? [];

    expect(ruleIds).toContain("nest-boot/graphql-no-direct-nestjs-import");
    expect(ruleIds).toContain(
      "nest-boot/database-entity-property-definite-assignment",
    );
    expect(ruleIds.every((id) => id?.startsWith("nest-boot/"))).toBe(true);
  });

  it("enforces generic TypeScript and JSDoc rules without Nest Boot rules under @nest-boot/eslint/base", async () => {
    await mkdir(join(fixtureDirectory, "test"), { recursive: true });
    await Promise.all([
      writeFile(
        join(fixtureDirectory, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            target: "ES2023",
          },
          include: ["*.ts", "test/*.ts"],
        }),
      ),
      writeFile(
        join(fixtureDirectory, "generic.ts"),
        [
          'import { Query } from "@nestjs/graphql";',
          "",
          "const unusedValue = 42;",
          "",
          "/**",
          " * Formats a label.",
          " * @param {string} label - Input label.",
          " * @returns Formatted label.",
          " */",
          "export async function formatLabel(label: string): Promise<string> {",
          "  return label;",
          "}",
          "",
          "export { Query };",
          "",
        ].join("\n"),
      ),
      writeFile(
        join(fixtureDirectory, "test/sample.test.ts"),
        [
          "class Probe {",
          "  ping(): boolean {",
          "    return true;",
          "  }",
          "}",
          "",
          "export const allowedInGenericPreset = async (): Promise<() => boolean> =>",
          "  new Probe().ping;",
          "",
        ].join("\n"),
      ),
    ]);

    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfig: base,
      overrideConfigFile: true,
    });

    const results = await eslint.lintFiles([
      join(fixtureDirectory, "generic.ts"),
      join(fixtureDirectory, "test/sample.test.ts"),
    ]);
    const genericRuleIds =
      results[0]?.messages.map((message) => message.ruleId) ?? [];

    expect(genericRuleIds).toContain("@typescript-eslint/no-unused-vars");
    expect(genericRuleIds).toContain("@typescript-eslint/require-await");
    expect(genericRuleIds).toContain("jsdoc/no-types");
    expect(genericRuleIds.some((id) => id?.startsWith("nest-boot/"))).toBe(
      false,
    );
    expect(results[1]?.messages).toEqual([]);
  });

  it.each([
    ["@nest-boot/eslint/app", app],
    ["@nest-boot/eslint/library", library],
  ])(
    "restricts direct process.env access while allowing ConfigService, tests, bootstrap overrides, and options.env under %s",
    async (_presetName, preset) => {
      await Promise.all(
        ["src/utils", "test/integration", "test/e2e"].map(async (directory) => {
          await mkdir(join(fixtureDirectory, directory), { recursive: true });
        }),
      );

      const files: Record<string, string> = {
        "tsconfig.json": JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            strict: true,
            target: "ES2023",
          },
          include: ["src/**/*.ts", "test/**/*.ts"],
        }),
        "src/utils/read-env.util.ts": [
          "/**",
          " * Reads and mutates process.env directly.",
          " * @param key - Environment variable name.",
          " * @param value - Value to assign.",
          " * @returns Resolved port value.",
          " */",
          "export function readEnv(key: string, value: string): string {",
          "  const direct = process.env.PORT;",
          "  const indexed = process.env[key];",
          "  const { PORT } = process.env;",
          "  process.env.PORT = value;",
          '  return direct ?? indexed ?? PORT ?? "";',
          "}",
          "",
        ].join("\n"),
        "src/utils/config-usage.util.ts": [
          "interface ConfigServiceInstance {",
          "  get(key: string): string | undefined;",
          "  getOrThrow(key: string): string;",
          "}",
          "",
          "interface ModuleOptions {",
          "  env: string;",
          "  port: string;",
          "}",
          "",
          "declare const ConfigService: ConfigServiceInstance;",
          "",
          "/**",
          " * Reads configuration via ConfigService and unrelated env properties.",
          " * @param configService - Injected ConfigService instance.",
          " * @param options - Resolved module options with an unrelated env property.",
          " * @returns Combined configuration string.",
          " */",
          "export function configUsage(",
          "  configService: ConfigServiceInstance,",
          "  options: ModuleOptions,",
          "): string {",
          "  void process.cwd();",
          "  return (",
          '    configService.get("PORT") ??',
          '    configService.getOrThrow("HOST") +',
          '      (ConfigService.get("APP_URL") ?? ConfigService.getOrThrow("APP_NAME")) +',
          "      options.port +",
          "      options.env",
          "  );",
          "}",
          "",
        ].join("\n"),
        "src/utils/bootstrap.util.ts": [
          "/**",
          " * Checks production mode before DI initializes.",
          " * @returns True in production mode.",
          " */",
          "export function bootstrap(): boolean {",
          "  // eslint-disable-next-line no-restricted-properties -- Bootstrap mode selection",
          '  return process.env.NODE_ENV === "production";',
          "}",
          "",
        ].join("\n"),
        "src/utils/read-env.util.spec.ts":
          'export const unitEnv = process.env.PORT ?? "4000";\n',
        "src/utils/read-env.util.spec-d.ts":
          "export const typeTestEnv = process.env.PORT;\n",
        "test/integration/env.spec.ts":
          'export const integrationEnv = process.env.PORT ?? "4000";\n',
        "test/e2e/env.spec.ts":
          'export const e2eEnv = process.env.PORT ?? "4000";\n',
      };

      await Promise.all(
        Object.entries(files).map(async ([relativePath, content]) => {
          await writeFile(join(fixtureDirectory, relativePath), content);
        }),
      );

      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const targets = Object.keys(files).filter(
        (key) => key !== "tsconfig.json",
      );
      const results = await eslint.lintFiles(
        targets.map((target) => join(fixtureDirectory, target)),
      );
      const byFile = new Map(
        results.map((result) => [result.filePath, result]),
      );
      const getResult = (relativePath: string) =>
        byFile.get(join(fixtureDirectory, relativePath));

      const violationMessages =
        getResult("src/utils/read-env.util.ts")?.messages ?? [];
      expect(violationMessages).toHaveLength(4);
      for (const message of violationMessages) {
        expect(message.ruleId).toBe("no-restricted-properties");
        expect(message.severity).toBe(2);
        expect(message.message).toContain("ConfigService.get()");
        expect(message.message).toContain("ConfigService.getOrThrow()");
        expect(message.message).toContain("explicit option");
      }

      for (const allowedFile of [
        "src/utils/config-usage.util.ts",
        "src/utils/bootstrap.util.ts",
        "src/utils/read-env.util.spec.ts",
        "src/utils/read-env.util.spec-d.ts",
        "test/integration/env.spec.ts",
        "test/e2e/env.spec.ts",
      ]) {
        expect(getResult(allowedFile)?.messages, allowedFile).toEqual([]);
      }
    },
  );
});
