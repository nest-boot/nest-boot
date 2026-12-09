import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import nestBoot from "@nest-boot/eslint";
import app from "@nest-boot/eslint/app";
import eslintPlugin from "@nest-boot/eslint/eslint-plugin";
import library from "@nest-boot/eslint/library";
import tsParser from "@typescript-eslint/parser";
import { ESLint } from "eslint";

describe("eslint domain and boundary rules integration", () => {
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
        "function formatIssue() {}",
        ["utilMissing"],
      ],
      [
        "services/issue.service.ts",
        "function normalizeTitle(title: string) { return title.trim(); }\nexport class IssueService {}",
        [],
      ],
      [
        "utils/format-issue.util.ts",
        "const trimTitle = (value: string) => value.trim();\nexport function formatIssue(value: string) { return trimTitle(value); }",
        [],
      ],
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
      for (const [path, expected] of [
        ["services/issue.service.schema.spec.ts", []],
        ["services/issue.service.schema.spec-d.ts", []],
        [
          "services/issue.service.a.b.spec.ts",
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
      "IssueAgent extends BaseAgent({})",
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
});
