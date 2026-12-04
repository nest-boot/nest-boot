import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

import nestBoot from "@nest-boot/eslint";
import app from "@nest-boot/eslint/app";
import eslintPlugin from "@nest-boot/eslint/eslint-plugin";
import library from "@nest-boot/eslint/library";
import recommended from "@nest-boot/eslint/recommended";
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
    ["app-structure", app],
    ["library-structure", library],
  ] as const)(
    "requires Ref types and ref options for %s to-one associations",
    async (namespace, preset) => {
      const directory = join(fixtureDirectory, "src/app/catalog/entities");
      await mkdir(directory, { recursive: true });
      await writeFile(
        join(fixtureDirectory, "tsconfig.json"),
        JSON.stringify({ include: ["src/**/*.ts"] }),
      );
      const file = join(directory, "book.entity.ts");
      await writeFile(
        file,
        `import type { Opt, Ref as EntityRef } from "@mikro-orm/core";
import type * as ormTypes from "@mikro-orm/core";
import { ManyToOne, OneToOne, OneToOne as RelatedTo } from "@mikro-orm/decorators/legacy";
import * as orm from "@mikro-orm/decorators/legacy";

type Author = { id: string };
type Ref<T> = T;
declare const observe: PropertyDecorator;

export class Book {
  @observe
  @ManyToOne({ ref: true })
  author!: EntityRef<Author>;

  @orm.OneToOne({ "ref": true, nullable: true })
  translator: Opt<ormTypes.Ref<Author> | null> = null;

  @RelatedTo(() => null, { ref: true, mapToPk: false })
  editor!: EntityRef<Author>;

  @ManyToOne()
  missing!: EntityRef<Author>;

  @OneToOne({ ref: true, mapToPk: true })
  mapped!: EntityRef<Author>;

  @ManyToOne({ ref: true })
  unrelatedRef!: Ref<Author>;
}
`,
      );
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: [...preset],
        overrideConfigFile: true,
      });

      const [result] = await eslint.lintFiles([file]);
      expect(
        result?.messages
          .filter(
            ({ ruleId }) => ruleId === `${namespace}/to-one-relation-reference`,
          )
          .map(({ messageId }) => messageId),
      ).toEqual(["options", "options", "type"]);
    },
  );

  it.each([
    ["app-structure", app],
    ["library-structure", library],
  ] as const)(
    "requires BaseEntity inheritance in %s entity files",
    async (namespace, preset) => {
      const directory = join(fixtureDirectory, "src/app/catalog/entities");
      await mkdir(directory, { recursive: true });
      await writeFile(
        join(fixtureDirectory, "tsconfig.json"),
        JSON.stringify({ include: ["src/**/*.ts"] }),
      );
      const file = join(directory, "catalog-item.entity.ts");
      await writeFile(
        file,
        `import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

const mixinWorkspace = <TBase>(base: TBase) => base;
class PlainParent {}

@Entity()
export class ValidDirect extends BaseEntity {}

@Entity()
export class ValidMixin extends mixinWorkspace(BaseEntity) {}

@Entity()
export abstract class AbstractStandalone {}

@Entity({ abstract: true })
export class ConfiguredAbstract {}

export class PlainHelper {}

@Entity()
export class MissingBase {}

@Entity()
export class NonBaseParent extends PlainParent {}
`,
      );
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: [...preset],
        overrideConfigFile: true,
      });

      const [result] = await eslint.lintFiles([file]);
      expect(
        result?.messages
          .filter(({ ruleId }) => ruleId === `${namespace}/entity-base-class`)
          .map(({ messageId, line }) => ({ messageId, line })),
      ).toEqual([
        { messageId: "missingBaseEntity", line: 22 },
        { messageId: "missingBaseEntity", line: 25 },
      ]);
    },
  );

  it("enforces cross-file repository definition and registration rules via app preset", async () => {
    const domainDir = join(fixtureDirectory, "src/app/catalog");
    await mkdir(join(domainDir, "entities"), { recursive: true });
    await mkdir(join(domainDir, "repositories"), { recursive: true });
    await writeFile(
      join(fixtureDirectory, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "NodeNext",
          moduleResolution: "NodeNext",
        },
        include: ["src/**/*.ts"],
      }),
    );

    const entityFile = join(domainDir, "entities/item.entity.ts");
    const validRepoFile = join(domainDir, "repositories/item.repository.ts");
    const badRepoFile = join(
      domainDir,
      "repositories/wrong-item.repository.ts",
    );
    const moduleFile = join(domainDir, "catalog.module.ts");

    await Promise.all([
      writeFile(
        entityFile,
        `import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

@Entity()
export class Item extends BaseEntity {}
`,
      ),
      writeFile(
        validRepoFile,
        `import { EntityRepository, Repository } from "@nest-boot/database";
import { Item } from "../entities/item.entity.js";

@Repository(Item)
export class ItemRepository extends EntityRepository<Item> {}
`,
      ),
      writeFile(
        badRepoFile,
        `import { EntityRepository, Repository } from "@nest-boot/database";
import { Injectable } from "@nestjs/common";
import { Item } from "../entities/item.entity.js";

@Injectable()
@Repository(Item)
export class WrongItemRepository extends EntityRepository<Item> {}
`,
      ),
      writeFile(
        moduleFile,
        `import { Module } from "@nestjs/common";
import { DatabaseModule } from "@nest-boot/database";
import { Item } from "./entities/item.entity.js";
import { ItemRepository } from "./repositories/item.repository.js";

@Module({
  imports: [
    DatabaseModule.forFeature({
      entities: [Item],
      repositories: [ItemRepository],
    }),
  ],
  providers: [ItemRepository],
})
export class CatalogModule {}
`,
      ),
    ]);

    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfig: [...app],
      overrideConfigFile: true,
      fix: true,
    });

    const results = await eslint.lintFiles([
      validRepoFile,
      badRepoFile,
      moduleFile,
    ]);

    const validRepoResult = results.find((r) => r.filePath === validRepoFile);
    expect(validRepoResult?.messages).toEqual([]);

    const badRepoResult = results.find((r) => r.filePath === badRepoFile);
    expect(
      badRepoResult?.messages
        .filter(
          ({ ruleId }) => ruleId === "nest-boot/database-repository-definition",
        )
        .map(({ messageId }) => messageId),
    ).toEqual(["noInjectable", "repositoryName"]);

    const moduleResult = results.find((r) => r.filePath === moduleFile);
    expect(
      moduleResult?.messages
        .filter(
          ({ ruleId }) =>
            ruleId === "nest-boot/database-repository-registration",
        )
        .map(({ messageId }) => messageId),
    ).toEqual(["noProviderRegistration"]);
    expect(moduleResult?.output).toContain(
      "DatabaseModule.forFeature({\n      repositories: [ItemRepository],\n    })",
    );
  });

  it("enforces prefer-repository and no-repository-export across typed domain files", async () => {
    const domainDir = join(fixtureDirectory, "src/app/billing");
    await mkdir(join(domainDir, "entities"), { recursive: true });
    await mkdir(join(domainDir, "repositories"), { recursive: true });
    await mkdir(join(domainDir, "services"), { recursive: true });
    await mkdir(join(fixtureDirectory, "test/e2e"), { recursive: true });

    const invoiceEntity = join(domainDir, "entities/invoice.entity.ts");
    const logEntity = join(domainDir, "entities/billing-log.entity.ts");
    const invoiceRepo = join(domainDir, "repositories/invoice.repository.ts");
    const serviceFile = join(domainDir, "services/billing.service.ts");
    const moduleFile = join(domainDir, "billing.module.ts");
    const e2eTestFile = join(fixtureDirectory, "test/e2e/billing.spec.ts");
    await writeFile(
      join(fixtureDirectory, "tsconfig.json"),
      JSON.stringify({
        compilerOptions: {
          module: "NodeNext",
          moduleResolution: "NodeNext",
        },
        include: ["src/**/*.ts", "test/**/*.ts"],
      }),
    );

    await Promise.all([
      writeFile(
        e2eTestFile,
        `import { EntityManager } from "@mikro-orm/core";
import { Invoice } from "../../src/app/billing/entities/invoice.entity.js";

export function verifyInvoice(em: EntityManager) {
  return em.findOne(Invoice, {});
}
`,
      ),
      writeFile(
        invoiceEntity,
        `import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

@Entity()
export class Invoice extends BaseEntity {}
`,
      ),
      writeFile(
        logEntity,
        `import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

@Entity()
export class BillingLog extends BaseEntity {}
`,
      ),
      writeFile(
        invoiceRepo,
        `import { EntityManager } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";
import { Invoice } from "../entities/invoice.entity.js";

@Repository(Invoice)
export class InvoiceRepository extends EntityRepository<Invoice> {
  listAll(em: EntityManager) {
    return em.find(Invoice, {});
  }
}
`,
      ),
      writeFile(
        serviceFile,
        `import { EntityManager } from "@mikro-orm/core";
import { Injectable } from "@nestjs/common";
import { BillingLog } from "../entities/billing-log.entity.js";
import { Invoice } from "../entities/invoice.entity.js";

@Injectable()
export class BillingService {
  constructor(private readonly em: EntityManager) {}

  findInvoice(id: string) {
    return this.em.findOne(Invoice, { id });
  }

  findLogs() {
    return this.em.find(BillingLog, {});
  }
}
`,
      ),
      writeFile(
        moduleFile,
        `import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";
import { InvoiceRepository } from "./repositories/invoice.repository.js";
import { BillingService } from "./services/billing.service.js";

@Module({
  imports: [DatabaseModule.forFeature({ repositories: [InvoiceRepository] })],
  providers: [BillingService],
  exports: [BillingService, InvoiceRepository],
})
export class BillingModule {}
`,
      ),
    ]);

    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfig: [...app],
      overrideConfigFile: true,
    });

    const results = await eslint.lintFiles([
      invoiceRepo,
      serviceFile,
      moduleFile,
      e2eTestFile,
    ]);

    const repoResult = results.find((r) => r.filePath === invoiceRepo);
    expect(
      repoResult?.messages.filter(
        ({ ruleId }) => ruleId === "nest-boot/database-prefer-repository",
      ),
    ).toEqual([]);

    const e2eResult = results.find((r) => r.filePath === e2eTestFile);
    expect(
      e2eResult?.messages.filter(
        ({ ruleId }) => ruleId === "nest-boot/database-prefer-repository",
      ),
    ).toEqual([]);

    const serviceResult = results.find((r) => r.filePath === serviceFile);
    expect(
      serviceResult?.messages
        .filter(
          ({ ruleId }) => ruleId === "nest-boot/database-prefer-repository",
        )
        .map(({ messageId }) => messageId),
    ).toEqual(["preferRepository"]);

    const moduleResult = results.find((r) => r.filePath === moduleFile);
    expect(
      moduleResult?.messages
        .filter(({ ruleId }) => ruleId === "app-structure/no-repository-export")
        .map(({ messageId }) => messageId),
    ).toEqual(["noRepositoryExport"]);
  });

  it.each([
    { exported: "DomainService", shouldFix: true },
    { exported: "selected", shouldFix: false },
  ])(
    "checks whether the $exported export needs the direct database import",
    async ({ exported, shouldFix }) => {
      await writeFile(
        join(fixtureDirectory, "domain.service.ts"),
        "export class DomainService {}",
      );
      const code = `import { Module } from "@nestjs/common"; import { DatabaseModule as DB } from "@nest-boot/database"; import { DomainService } from "./domain.service.js"; let selected = DB; @Module({ imports: [DB, DB.forFeature({})], providers: [DomainService], exports: [${exported}] }) class Feature {}`;
      await writeFile(join(fixtureDirectory, "feature.module.ts"), code);
      const ruleId = "nest-boot/database-no-redundant-module-import";
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfigFile: true,
        fix: true,
        overrideConfig: [
          {
            files: ["**/*.ts"],
            languageOptions: {
              parser: tsParser,
              parserOptions: {
                project: "./tsconfig.json",
                tsconfigRootDir: fixtureDirectory,
              },
            },
            plugins: { "nest-boot": nestBoot },
            rules: { [ruleId]: "error" },
          },
        ],
      });
      const [result] = await eslint.lintFiles(["feature.module.ts"]);
      expect(result.messages).toEqual([]);
      expect(result.output).toBe(
        shouldFix
          ? code.replace("[DB, DB.forFeature", "[DB.forFeature")
          : undefined,
      );
    },
  );

  it("keeps database re-exports out of domain module APIs", async () => {
    const ruleId = "app-structure/no-database-module-reexport";
    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfigFile: true,
      overrideConfig: [
        { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
        ...app.filter(({ rules }) => rules?.[ruleId]),
      ],
    });
    const source =
      'import * as nest from "@nestjs/common"; import { DatabaseModule as DB } from "@nest-boot/database"; @nest.Module({ imports: [DB], exports: [DB, DB.forFeature({}), IssueService] }) class IssueModule {}';
    const domain = "src/app/issue/issue.module.ts";
    for (const [filePath, code, expected] of [
      [domain, source, 2],
      [
        domain,
        source
          .replace(
            "@nest.Module",
            "const first = [DB]; const shared = [...first]; @nest.Module",
          )
          .replace(
            "DB, DB.forFeature({}), IssueService",
            "...shared, IssueService",
          ),
        1,
      ],
      [
        domain,
        source
          .replace(
            "@nest.Module",
            "const feature = DB.forFeature({}); @nest.Module",
          )
          .replace("DB, DB.forFeature({}), IssueService", "feature"),
        1,
      ],
      [domain, source.replace("@nest-boot/database", "other"), 0],
      [domain, source.replace("@nestjs/common", "other"), 0],
      [
        domain,
        source.replace("DB, DB.forFeature({}), IssueService", "IssueService"),
        0,
      ],
      ["src/app/app.module.ts", source, 0],
      ["src/app/modules/database.module.ts", source, 0],
    ] as const) {
      const [result] = await eslint.lintText(code, { filePath });
      expect(
        result.messages.filter((message) => message.ruleId === ruleId),
      ).toHaveLength(expected);
    }
  });

  it("keeps repository providers out of domain module exports", async () => {
    const ruleId = "app-structure/no-repository-export";
    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfigFile: true,
      overrideConfig: [
        { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
        ...app.filter(({ rules }) => rules?.[ruleId]),
      ],
    });
    const domain = "src/app/issue/issue.module.ts";
    for (const [filePath, code, expected] of [
      [
        domain,
        'import { Module } from "@nestjs/common"; import { IssueRepository } from "./repositories/issue.repository.js"; import { IssueService } from "./services/issue.service.js"; @Module({ exports: [IssueRepository, IssueService] }) class IssueModule {}',
        1,
      ],
      [
        domain,
        'import { Module } from "@nestjs/common"; import { EntityRepository, Repository } from "@nest-boot/database"; class Issue {} @Repository(Issue) class CustomRepo extends EntityRepository<Issue> {} const shared = [CustomRepo]; @Module({ exports: [...shared] }) class IssueModule {}',
        1,
      ],
      [
        domain,
        'import { Module } from "@nestjs/common"; import * as repos from "./issue.repository.js"; @Module({ exports: [{ provide: "TOKEN", useClass: repos.CustomAlias }] }) class IssueModule {}',
        1,
      ],
      [
        domain,
        'import { Module } from "@nestjs/common"; import { IssueService } from "./services/issue.service.js"; @Module({ exports: [IssueService] }) class IssueModule {}',
        0,
      ],
      [
        "src/app/app.module.ts",
        'import { Module } from "@nestjs/common"; import { IssueRepository } from "./issue/repositories/issue.repository.js"; @Module({ exports: [IssueRepository] }) class AppModule {}',
        0,
      ],
      [
        "src/app/modules/database.module.ts",
        'import { Module } from "@nestjs/common"; import { IssueRepository } from "../issue/repositories/issue.repository.js"; @Module({ exports: [IssueRepository] }) class DatabaseModule {}',
        0,
      ],
    ] as const) {
      const [result] = await eslint.lintText(code, { filePath });
      expect(
        result.messages.filter((message) => message.ruleId === ruleId),
      ).toHaveLength(expected);
    }
  });

  it("distinguishes Nest module classes from dynamic registrations", async () => {
    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfigFile: true,
      overrideConfig: [
        { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
        ...app.filter(
          ({ rules }) => rules?.["app-structure/module-definition"],
        ),
      ],
    });
    const cases = [
      [
        "src/app/issue/issue.module.ts",
        'import { Module as NestModule } from "@nestjs/common";\n@NestModule({}) export class IssueModule {}',
        [],
      ],
      [
        "src/app/issue/issue.module.ts",
        'import * as nest from "@nestjs/common";\n@nest.Module({}) export class OtherModule {}',
        ["name"],
      ],
      [
        "src/app/issue/issue.module.ts",
        "export class IssueModule {}",
        ["missing"],
      ],
      [
        "src/app/issue/issue.ts",
        'import { Module } from "@nestjs/common";\n@Module({}) export class IssueModule {}',
        ["location"],
      ],
      [
        "src/app/issue/issue.spec.ts",
        'import { Module } from "@nestjs/common";\n@Module({}) class FixtureModule {}',
        [],
      ],
      [
        "src/app/modules/auth.module.ts",
        "export const AuthModule = { module: class {} };",
        [],
      ],
      [
        "src/app/modules/auth.module.ts",
        'import { Module } from "@nestjs/common";\n@Module({}) export class AuthModule {}',
        ["location"],
      ],
    ] as const;

    for (const [filePath, source, expected] of cases) {
      const [result] = await eslint.lintText(source, { filePath });
      expect(
        result.messages
          .filter(({ ruleId }) => ruleId === "app-structure/module-definition")
          .map(({ messageId }) => messageId),
        filePath,
      ).toEqual(expected);
    }
  });

  it("checks implementation names and class roles for application files", async () => {
    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfigFile: true,
      overrideConfig: [
        { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
        ...app.filter(
          ({ rules }) =>
            rules?.["app-structure/module-definition"] ??
            rules?.["app-structure/class-definition"],
        ),
      ],
    });
    const cases = [
      [
        "issue.ts",
        'import { Entity } from "@mikro-orm/decorators/legacy";\n@Entity() export class Issue {}',
        ["file"],
      ],
      [
        "issue.ts",
        'import { InputType } from "@nest-boot/graphql";\n@InputType() export class CreateIssueInput {}',
        ["file"],
      ],
      [
        "issue.ts",
        'import { Resolver } from "@nest-boot/graphql";\n@Resolver() export class IssueResolver {}',
        ["file"],
      ],
      [
        "issue.ts",
        'import { Controller } from "@nestjs/common";\n@Controller() export class IssueController {}',
        ["file"],
      ],
      [
        "issue.ts",
        'import { Command } from "@nest-boot/command";\n@Command() export class IssueCommand {}',
        ["file"],
      ],
      [
        "issue.ts",
        'import { Processor } from "@nestjs/bullmq";\n@Processor() export class IssueProcessor {}',
        ["file"],
      ],
      [
        "issue.ts",
        'import { Cron } from "@nest-boot/schedule";\nexport class IssueScheduler { @Cron("daily") run() {} }',
        ["file"],
      ],
      [
        "dtos/issue.args.ts",
        'import { ArgsType, ConnectionArgs } from "@nest-boot/graphql";\n@ArgsType() export class IssueArgs extends ConnectionArgs {}',
        ["name"],
      ],
      [
        "dtos/issue.connection.ts",
        'import { ObjectType } from "@nest-boot/graphql";\n@ObjectType() export class IssueConnection extends ParentConnection {}',
        [],
      ],
      [
        "tools/issue.tool.ts",
        'import { ParentTool } from "./parent.tool.js";\nexport class IssueTool extends ParentTool {}',
        [],
      ],
      ["dtos/issue.input.ts", "export const issue = true;", ["missing"]],
      ["detached.ts", "export class Issue {}", ["classFile"]],
      ["issue.ts", "export class issue {}", ["name"]],
      ["utils/issue.util.ts", "export const issue = true;", ["utilMissing"]],
      [
        "utils/format-issue.util.ts",
        "export const formatIssue = (() => 1) satisfies () => number;",
        [],
      ],
      [
        "utils/format-issue.util.ts",
        "export default function () {}",
        ["utilName"],
      ],
      [
        "utils/format-issue.util.ts",
        "export function formatIssue() {}\nexport function otherIssue() {}",
        ["single", "utilFile"],
      ],
      [
        "utils/format-issue.util.ts",
        "export function formatIssue() {}\nexport class Issue {}",
        ["single", "classFile"],
      ],
    ] as const;

    for (const [path, source, expected] of cases) {
      const [result] = await eslint.lintText(source, {
        filePath: `src/app/issue/${path}`,
      });
      expect(
        result.messages
          .filter(({ ruleId }) => ruleId === "app-structure/class-definition")
          .map(({ messageId }) => messageId),
        path,
      ).toEqual(expected);
    }
  });

  it.each([
    ["app", app, "src/app/issue"],
    ["library", library, "src"],
    ["library subdomain", library, "src/domain"],
  ] as const)(
    "enforces schema file layout in %s",
    async (_, preset, domain) => {
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfigFile: true,
        overrideConfig: preset.filter(({ rules }) =>
          Object.keys(rules ?? {}).some((rule) =>
            rule.startsWith("check-file/"),
          ),
        ),
        ruleFilter: ({ ruleId }) => ruleId.startsWith("check-file/"),
      });
      for (const extension of ["ts", "spec.ts", "spec-d.ts"]) {
        for (const [path, expected] of [
          [`schemas/issue.schema.${extension}`, []],
          [`issue.schema.${extension}`, ["check-file/folder-match-with-fex"]],
          [
            `schemas/issue.${extension}`,
            ["check-file/filename-naming-convention"],
          ],
        ] as const) {
          const filePath = `${domain}/${path}`;
          const [result] = await eslint.lintText("export {};", { filePath });
          expect(
            result.messages.map(({ ruleId }) => ruleId),
            filePath,
          ).toEqual(expected);
        }
      }
    },
  );

  it("allows multiple fixtures in colocated type tests", async () => {
    const eslint = new ESLint({
      cwd: fixtureDirectory,
      overrideConfigFile: true,
      overrideConfig: [
        { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
        ...app.filter(
          ({ rules }) =>
            rules?.["app-structure/module-definition"] ??
            rules?.["app-structure/class-definition"] ??
            rules?.["check-file/filename-naming-convention"],
        ),
      ],
    });
    const [result] = await eslint.lintText(
      'import { Module } from "@nestjs/common";\n@Module({}) class FixtureModule {}\nclass Fixture {}',
      { filePath: "src/app/issue/services/issue.service.spec-d.ts" },
    );
    expect(result.messages).toEqual([]);
  });

  it.each([
    [
      "workflows/publish-issue.workflow.ts",
      'import { BaseWorkflow as WorkflowBase } from "@nest-boot/mastra";',
      "PublishIssueWorkflow extends WorkflowBase({})",
    ],
    [
      "steps/load-issue.step.ts",
      'import * as mastra from "@nest-boot/mastra";',
      "LoadIssueStep extends mastra.BaseStep({})",
    ],
    [
      "agents/issue.agent.ts",
      'import { BaseAgent } from "@nest-boot/mastra";',
      "IssueAgent extends BaseAgent",
    ],
    [
      "tools/create-issue.tool.ts",
      'import { BaseTool } from "@nest-boot/mastra";',
      "CreateIssueTool extends BaseTool({})",
    ],
  ])(
    "places a Mastra implementation in %s",
    async (path, statement, declaration) => {
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfigFile: true,
        overrideConfig: [
          { files: ["**/*.ts"], languageOptions: { parser: tsParser } },
          ...app.filter(
            ({ rules }) =>
              rules?.["app-structure/class-definition"] ??
              rules?.["check-file/filename-naming-convention"],
          ),
        ],
      });
      const lint = async (name: string, definition: string) =>
        await eslint.lintText(`${statement}\nexport class ${definition} {}\n`, {
          filePath: `src/app/issue/${name}`,
        });
      const [valid] = await lint(path, declaration);
      expect(valid?.messages).toEqual([]);

      const [misplaced] = await lint(path.split("/")[1] ?? "", declaration);
      expect(misplaced?.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "check-file/folder-match-with-fex",
        }),
      );

      const [misnamed] = await lint("implementation.ts", declaration);
      expect(misnamed?.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/class-definition",
          message: expect.stringContaining(path),
        }),
      );

      const [wrongClass] = await lint(
        path,
        declaration.replace(/^\w+/, "Wrong"),
      );
      expect(wrongClass?.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/class-definition",
          messageId: "name",
        }),
      );
    },
  );

  it("enables ESLint rule authoring checks in the plugin preset", async () => {
    const config = new ESLint({
      cwd: fixtureDirectory,
      overrideConfig: eslintPlugin,
      overrideConfigFile: true,
    });
    const implementation = await config.calculateConfigForFile(
      "src/rules/my-rule.ts",
    );
    const test = await config.calculateConfigForFile(
      "src/rules/my-rule.spec.ts",
    );
    expect(implementation?.rules).toMatchObject({
      "eslint-plugin/require-meta-docs-description": expect.arrayContaining([
        2,
      ]),
      "eslint-plugin/require-meta-docs-recommended": expect.arrayContaining([
        2,
      ]),
    });
    expect(test?.rules).not.toHaveProperty(
      "eslint-plugin/require-meta-docs-description",
    );
  });

  describe.each([
    ["@nest-boot/eslint/recommended", recommended],
    ["@nest-boot/eslint/app", app],
    ["@nest-boot/eslint/library", library],
    ["@nest-boot/eslint/eslint-plugin", eslintPlugin],
  ])("%s", (_presetName, preset) => {
    it("lints TypeScript from a consuming project", async () => {
      const validFile = join(fixtureDirectory, "valid.ts");
      const invalidFile = join(fixtureDirectory, "invalid.ts");
      await Promise.all([
        writeFile(validFile, "export const answer = 42;\n"),
        writeFile(invalidFile, "const unusedValue = 42;\nexport {};\n"),
      ]);
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const validResults = await eslint.lintFiles([validFile]);
      const invalidResults = await eslint.lintFiles([invalidFile]);
      const validResult = validResults[0];
      const invalidResult = invalidResults[0];

      expect(validResult.errorCount).toBe(0);
      expect(invalidResult.messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            ruleId: "@typescript-eslint/no-unused-vars",
            severity: 2,
          }),
        ]),
      );
    });

    it("accepts JSDoc with TypeScript-inferred types and template tags", async () => {
      const file = join(fixtureDirectory, "documented.ts");
      await writeFile(
        file,
        `/**
 * Returns the supplied value unchanged.
 * @template T - The value type.
 * @param value - The value to return.
 * @returns The original value.
 */
export function identity<T>(value: T): T {
  return value;
}
`,
      );
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const results = await eslint.lintFiles([file]);

      expect(results[0]?.messages).toEqual([]);
    });

    it.each([
      [
        "nest-boot/graphql-field-definite-assignment",
        `import { Field, ObjectType } from "@nestjs/graphql";

@ObjectType()
export class Book {
  @Field()
  title: string;
}
`,
      ],
      [
        "nest-boot/database-entity-property-definite-assignment",
        `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
export class Book {
  @Property()
  title: string;
}
`,
      ],
    ])(
      "reports and suppresses %s by its namespaced ID",
      async (ruleId, code) => {
        const sourceFile = join(fixtureDirectory, "book.ts");
        const suppressedFile = join(fixtureDirectory, "suppressed-book.ts");
        await Promise.all([
          writeFile(sourceFile, code),
          writeFile(suppressedFile, `/* eslint-disable ${ruleId} */\n${code}`),
        ]);
        const eslint = new ESLint({
          cwd: fixtureDirectory,
          overrideConfig: preset,
          overrideConfigFile: true,
        });

        const [reported, suppressed] = await eslint.lintFiles([
          sourceFile,
          suppressedFile,
        ]);

        expect(reported.messages).toContainEqual(
          expect.objectContaining({ ruleId, severity: 2 }),
        );
        expect(suppressed.messages).not.toContainEqual(
          expect.objectContaining({ ruleId }),
        );
        expect(suppressed.suppressedMessages).toContainEqual(
          expect.objectContaining({ ruleId, severity: 2 }),
        );
      },
    );

    it("checks processor names through the nest-boot plugin", async () => {
      const validFile = join(fixtureDirectory, "processor.ts");
      const invalidFile = join(fixtureDirectory, "wrong-processor.ts");
      const code = `import { Processor as Consume } from "@nest-boot/queue";
class EmailQueue {}
@Consume(EmailQueue)
export class EmailProcessor {}
`;
      await Promise.all([
        writeFile(validFile, code),
        writeFile(
          invalidFile,
          code.replace("class EmailProcessor", "class SmsProcessor"),
        ),
      ]);
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });
      const results = await eslint.lintFiles([validFile, invalidFile]);
      const namingMessages = results
        .flatMap((result) => result.messages)
        .filter(
          (message) => message.ruleId === "nest-boot/queue-processor-name",
        );
      expect(namingMessages).toEqual([
        expect.objectContaining({
          severity: 2,
          message: 'Processor for "EmailQueue" must be named "EmailProcessor".',
        }),
      ]);
      expect(
        results.find((result) => result.filePath === validFile)?.messages,
      ).toEqual([]);
    });

    it("requires the Nest Boot GraphQL entry point in consuming projects", async () => {
      const validFile = join(fixtureDirectory, "resolver.ts");
      const invalidFile = join(fixtureDirectory, "upstream-resolver.ts");
      await Promise.all([
        writeFile(validFile, 'export { Query } from "@nest-boot/graphql";\n'),
        writeFile(invalidFile, 'export { Query } from "@nestjs/graphql";\n'),
      ]);
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const [valid, invalid] = await eslint.lintFiles([validFile, invalidFile]);

      expect(valid.messages).toEqual([]);
      expect(invalid.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/graphql-no-direct-nestjs-import",
          severity: 2,
        }),
      ]);
    });

    it.each([
      ["@typeParam T - The value type.", "jsdoc/check-tag-names"],
      ["@param {T} value - The value to return.", "jsdoc/no-types"],
      ["@param other - The value to return.", "jsdoc/check-param-names"],
      ["@throws When the value is invalid.", "jsdoc/require-throws-type"],
    ])("rejects nonstandard documentation: %s", async (tag, ruleId) => {
      const file = join(fixtureDirectory, "invalid-docs.ts");
      await writeFile(
        file,
        `/**
 * Returns the supplied value unchanged.
 * ${tag}
 * @returns The original value.
 */
export function identity<T>(value: T): T {
  return value;
}
`,
      );
      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const results = await eslint.lintFiles([file]);

      expect(results[0]?.messages).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ ruleId, severity: 2 }),
        ]),
      );
    });

    it("enforces test file layout conventions", async () => {
      await Promise.all(
        ["src/utils", "test/integration", "test/e2e"].map(async (directory) => {
          await mkdir(join(fixtureDirectory, directory), { recursive: true });
        }),
      );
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
            include: ["src/**/*.ts", "test/**/*.ts"],
          }),
        ),
        writeFile(
          join(fixtureDirectory, "src/utils/foo.util.ts"),
          "export function foo(): number {\n  return 1;\n}\n",
        ),
        writeFile(
          join(fixtureDirectory, "src/utils/foo.util.spec.ts"),
          "export const validUnit = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "src/utils/foo.util.spec-d.ts"),
          "export type ValidType = string;\n",
        ),
        writeFile(
          join(fixtureDirectory, "test/integration/bar.spec.ts"),
          "export const validIntegration = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "test/e2e/baz.spec.ts"),
          "export const validE2e = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "test/foo.spec.ts"),
          "export const invalidTestDir = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "src/orphan.spec.ts"),
          "export const orphanSpec = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "src/foo.test.ts"),
          "export const wrongSuffix = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "test/e2e/foo.e2e-spec.ts"),
          "export const wrongE2eSuffix = true;\n",
        ),
        writeFile(
          join(fixtureDirectory, "src/foo.test-d.ts"),
          "export type WrongTypeSuffix = string;\n",
        ),
        writeFile(
          join(fixtureDirectory, "src/misnamed.ts"),
          'import { describe } from "vitest";\ndescribe("misnamed", () => {});\n',
        ),
      ]);

      const eslint = new ESLint({
        cwd: fixtureDirectory,
        overrideConfig: preset,
        overrideConfigFile: true,
      });

      const validResults = await eslint.lintFiles([
        join(fixtureDirectory, "src/utils/foo.util.spec.ts"),
        join(fixtureDirectory, "src/utils/foo.util.spec-d.ts"),
        join(fixtureDirectory, "test/integration/bar.spec.ts"),
        join(fixtureDirectory, "test/e2e/baz.spec.ts"),
      ]);
      for (const result of validResults) {
        expect(result.messages, result.filePath).toEqual([]);
      }

      const invalidResults = await eslint.lintFiles([
        join(fixtureDirectory, "test/foo.spec.ts"),
        join(fixtureDirectory, "src/orphan.spec.ts"),
        join(fixtureDirectory, "src/foo.test.ts"),
        join(fixtureDirectory, "test/e2e/foo.e2e-spec.ts"),
        join(fixtureDirectory, "src/foo.test-d.ts"),
        join(fixtureDirectory, "src/misnamed.ts"),
      ]);
      for (const result of invalidResults) {
        expect(result.messages, result.filePath).toContainEqual(
          expect.objectContaining({
            ruleId: "nest-boot/test-layout",
            severity: 2,
          }),
        );
      }
    });
  });

  it("applies only Nest Boot custom rules when using nestBoot.configs.recommended", async () => {
    // @ts-expect-error -- public d.ts rejects removed `standard` preset
    expect(nestBoot.configs.standard).toBeUndefined();
    // @ts-expect-error -- public d.ts rejects removed `rules` preset
    expect(nestBoot.configs.rules).toBeUndefined();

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
});
