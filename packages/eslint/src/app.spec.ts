import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import tsParser from "@typescript-eslint/parser";
import { ESLint } from "eslint";

import app from "./app.js";
import { appStructure } from "./app-structure/index.js";
import structure from "./app-structure-config.js";
import base from "./base.js";
import nestBoot from "./index.js";

describe("@nest-boot/eslint/app", () => {
  it("inherits base, recommended plugin rules, migration ignores, and app structure configurations in order", () => {
    expect(app).toEqual([
      { ignores: ["src/database/migrations/**"] },
      ...base,
      ...nestBoot.configs.recommended,
      ...structure,
    ]);
  });

  it("ignores migration files while enforcing test-layout on app sources", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "nest-boot-app-"));
    try {
      mkdirSync(join(cwd, "src/database/migrations"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({ include: ["src/**/*.ts"] }),
      );
      writeFileSync(
        join(cwd, "src/database/migrations/Migration1.ts"),
        "const unused = 1;\n",
      );
      writeFileSync(
        join(cwd, "src/orphan.spec.ts"),
        "export const orphan = true;\n",
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      expect(
        await eslint.isPathIgnored("src/database/migrations/Migration1.ts"),
      ).toBe(true);
      expect(await eslint.isPathIgnored("src/orphan.spec.ts")).toBe(false);

      const [result] = await eslint.lintFiles(["."]);
      expect(result?.messages).toEqual([
        expect.objectContaining({
          ruleId: "nest-boot/test-layout",
          messageId: "missingUnitImplementation",
        }),
      ]);
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("disallows test files under src/database/", async () => {
    const cwd = mkdtempSync(join(tmpdir(), "nest-boot-app-dbtests-"));
    try {
      mkdirSync(join(cwd, "src/database"), { recursive: true });
      writeFileSync(join(cwd, "package.json"), "{}");
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({ include: ["src/**/*.ts"] }),
      );
      writeFileSync(
        join(cwd, "src/database/seed.spec.ts"),
        "export const seedSpec = true;\n",
      );
      writeFileSync(
        join(cwd, "src/database/seed.test.ts"),
        "export const seedTest = true;\n",
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      const results = await eslint.lintFiles([
        "src/database/seed.spec.ts",
        "src/database/seed.test.ts",
      ]);

      for (const result of results) {
        expect(result.messages).toEqual([
          expect.objectContaining({
            ruleId: "no-restricted-syntax",
            message:
              "Tests in src/database/ are disallowed; test database behavior through domain services or test/e2e/ instead.",
          }),
        ]);
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("enforces app-structure/no-repository-export and module export resolution", async () => {
    const packageRoot = resolve(import.meta.dirname, "..");
    const cwd = mkdtempSync(join(packageRoot, ".eslint-app-unit-"));
    try {
      mkdirSync(join(cwd, "node_modules/@nest-boot/database"), {
        recursive: true,
      });
      mkdirSync(join(cwd, "node_modules/@nestjs/common"), {
        recursive: true,
      });
      mkdirSync(join(cwd, "src/app/issue/entities"), { recursive: true });
      mkdirSync(join(cwd, "src/app/issue/repositories"), { recursive: true });
      mkdirSync(join(cwd, "src/app/issue/services"), { recursive: true });

      writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            experimentalDecorators: true,
          },
          include: ["src/**/*.ts"],
        }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nest-boot/database/package.json"),
        JSON.stringify({ name: "@nest-boot/database", types: "./index.d.ts" }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nest-boot/database/index.d.ts"),
        [
          "export class BaseEntity {}",
          "export class EntityRepository<T extends object = BaseEntity> { _t?: T; }",
          "export function Repository(entity: unknown): ClassDecorator { return () => {}; }",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "node_modules/@nestjs/common/package.json"),
        JSON.stringify({ name: "@nestjs/common", types: "./index.d.ts" }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nestjs/common/index.d.ts"),
        "export function Module(_metadata?: unknown): ClassDecorator { return () => {}; }\n",
      );

      writeFileSync(
        join(cwd, "src/app/issue/entities/issue.entity.ts"),
        'import { BaseEntity } from "@nest-boot/database";\nexport class Issue extends BaseEntity {}\n',
      );
      writeFileSync(
        join(cwd, "src/app/issue/repositories/issue.repository.ts"),
        [
          'import { EntityRepository, Repository } from "@nest-boot/database";',
          'import { Issue } from "../entities/issue.entity.js";',
          "@Repository(Issue)",
          "export class IssueRepository extends EntityRepository<Issue> {}",
          "export default IssueRepository;",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/issue/services/issue.service.ts"),
        "export class IssueService {}\n",
      );

      const cases = [
        [
          "src/app/issue/issue.module.ts",
          [
            'import { Module } from "@nestjs/common";',
            'import { IssueRepository } from "./repositories/issue.repository.js";',
            'import { IssueService } from "./services/issue.service.js";',
            "@Module({ exports: [IssueRepository, IssueService] })",
            "export class IssueModule {}",
          ].join("\n"),
          ["IssueRepository"],
        ],
        [
          "src/app/issue/unresolved.module.ts",
          [
            'import { Module } from "@nestjs/common";',
            'import DefaultRepo from "./repositories/missing.repository.js";',
            'import * as repos from "./repositories/missing-ns.repository.js";',
            'import { "CustomRepository" as AliasedRepo } from "./missing.js";',
            'import { helper } from "./other.js";',
            "const badExport = 123;",
            "@Module()",
            "export class BareModule {}",
            "@Module({ exports: badExport })",
            "export class NonArrayModule {}",
            "@Module({ exports: [, helper] })",
            "export class SparseModule {}",
            "@Module({ exports: [DefaultRepo, repos.Other, AliasedRepo] })",
            "export class UnresolvedModule {}",
          ].join("\n"),
          ["DefaultRepo", "Other", "CustomRepository"],
        ],
        [
          "src/app/issue/provider-obj.module.ts",
          [
            'import { Module } from "@nestjs/common";',
            'import { IssueRepository } from "./repositories/issue.repository.js";',
            'import { IssueService } from "./services/issue.service.js";',
            "@Module({",
            "  exports: [",
            "    { provide: IssueRepository, useValue: {} },",
            '    { provide: "U", useClass: IssueRepository },',
            '    { provide: "E", useExisting: IssueRepository },',
            '    { provide: "S", useClass: IssueService },',
            '    { provide: "V", useValue: {} },',
            "  ],",
            "})",
            "export class ProviderObjModule {}",
          ].join("\n"),
          ["IssueRepository", "IssueRepository", "IssueRepository"],
        ],
        [
          "src/app/issue/local-spread.module.ts",
          [
            'import { Module } from "@nestjs/common";',
            'import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";',
            "class LocalEntity extends BaseEntity {}",
            "@Repository(LocalEntity)",
            "class LocalRepo extends EntityRepository<LocalEntity> {}",
            "const shared = [LocalRepo];",
            "@Module({ exports: [...shared] })",
            "export class LocalSpreadModule {}",
          ].join("\n"),
          ["LocalRepo"],
        ],
      ] as const;

      for (const [relativePath, code] of cases) {
        writeFileSync(join(cwd, relativePath), code);
      }

      const ruleId = "app-structure/no-repository-export";
      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: [
          {
            files: ["**/*.ts"],
            languageOptions: {
              parser: tsParser,
              parserOptions: { projectService: true },
            },
          },
          ...app.filter(({ rules }) => rules?.[ruleId]),
        ],
      });

      const results = await eslint.lintFiles(
        cases.map(([relativePath]) => relativePath),
      );

      for (const [caseIndex, [, , expectedRepos]] of cases.entries()) {
        const result = results[caseIndex];
        const repoMessages =
          result?.messages.filter((message) => message.ruleId === ruleId) ?? [];
        expect(repoMessages).toHaveLength(expectedRepos.length);
        for (const [index, repoName] of expectedRepos.entries()) {
          expect(repoMessages[index]?.message).toContain(`"${repoName}"`);
        }
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("seals utils/ and Mastra provider layer boundaries and blocks @nestjs/common Logger in app sources", async () => {
    const packageRoot = resolve(import.meta.dirname, "..");
    const cwd = mkdtempSync(join(packageRoot, ".eslint-app-boundaries-"));
    try {
      for (const dir of [
        "src/app/issue/controllers",
        "src/app/issue/entities",
        "src/app/issue/enums",
        "src/app/issue/repositories",
        "src/app/issue/services",
        "src/app/issue/tools",
        "src/app/issue/utils",
      ]) {
        mkdirSync(join(cwd, dir), { recursive: true });
      }

      writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            paths: { "@/*": ["./src/*"] },
          },
          include: ["src/**/*.ts"],
        }),
      );

      writeFileSync(
        join(cwd, "src/app/issue/entities/issue.entity.ts"),
        'import { BaseEntity } from "@nest-boot/database";\nexport class Issue extends BaseEntity {\n  status!: string;\n}\n',
      );
      writeFileSync(
        join(cwd, "src/app/issue/enums/issue-status.enum.ts"),
        'export enum IssueStatus {\n  OPEN = "OPEN",\n}\n',
      );
      writeFileSync(
        join(cwd, "src/app/issue/repositories/issue.repository.ts"),
        [
          'import { EntityRepository, Repository } from "@nest-boot/database";',
          "",
          'import { Issue } from "../entities/issue.entity.js";',
          "",
          "@Repository(Issue)",
          "export class IssueRepository extends EntityRepository<Issue> {}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/services/issue.service.ts"),
        "export class IssueService {}\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/controllers/issue.controller.ts"),
        "export class IssueController {}\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/utils/pure-helper.util.ts"),
        [
          'import type { Issue } from "../entities/issue.entity.js";',
          'import { IssueStatus } from "../enums/issue-status.enum.js";',
          "",
          "/**",
          " * Builds a pure issue status filter.",
          " * @returns Filter object.",
          " */",
          "export function pureHelper(): Pick<Issue, 'status'> {",
          "  return { status: IssueStatus.OPEN };",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/utils/impure-query.util.ts"),
        [
          'import { EntityManager } from "@mikro-orm/core";',
          'import { ConnectionManager } from "@nest-boot/graphql-connection";',
          'import { IssueController } from "../controllers/issue.controller.js";',
          'import { IssueRepository } from "../repositories/issue.repository.js";',
          'import { IssueService } from "../services/issue.service.js";',
          "export function impureQuery(",
          "  em: EntityManager,",
          "  cm: ConnectionManager,",
          "  repo: IssueRepository,",
          "  service: IssueService,",
          "  controller: IssueController,",
          "): number {",
          "  return [em, cm, repo, service, controller].length;",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/tools/create-issue.tool.ts"),
        [
          'import { EntityManager } from "@mikro-orm/core";',
          'import { IssueRepository } from "../repositories/issue.repository.js";',
          "export class CreateIssueTool {",
          "  readonly em?: EntityManager;",
          "  readonly repo?: IssueRepository;",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/services/legacy-log.service.ts"),
        [
          'import { Injectable, Logger } from "@nestjs/common";',
          "@Injectable()",
          "export class LegacyLogService {",
          "  readonly logger = new Logger(LegacyLogService.name);",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/services/legacy-log.service.spec.ts"),
        'import { Logger } from "@nestjs/common";\nexport const spyTarget = Logger;\n',
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      const results = await eslint.lintFiles([
        "src/app/issue/utils/pure-helper.util.ts",
        "src/app/issue/utils/impure-query.util.ts",
        "src/app/issue/tools/create-issue.tool.ts",
        "src/app/issue/services/legacy-log.service.ts",
        "src/app/issue/services/legacy-log.service.spec.ts",
      ]);
      const byRel = Object.fromEntries(
        results.map((res) => [
          res.filePath.slice(cwd.length + 1),
          res.messages,
        ]),
      );

      expect(byRel["src/app/issue/utils/pure-helper.util.ts"]).toEqual([]);

      const impureRuleIds =
        byRel["src/app/issue/utils/impure-query.util.ts"]?.map(
          (m) => m.ruleId,
        ) ?? [];
      expect(
        impureRuleIds.filter((id) => id === "app-structure/dependencies"),
      ).toHaveLength(3);
      expect(
        impureRuleIds.filter((id) => id === "no-restricted-imports"),
      ).toHaveLength(2);

      const toolRuleIds =
        byRel["src/app/issue/tools/create-issue.tool.ts"]?.map(
          (m) => m.ruleId,
        ) ?? [];
      expect(toolRuleIds).toContain("app-structure/dependencies");
      expect(toolRuleIds).toContain("no-restricted-imports");

      expect(
        byRel["src/app/issue/services/legacy-log.service.ts"]?.map(
          (m) => m.ruleId,
        ),
      ).toContain("nest-boot/logger-no-direct-nestjs-import");
      expect(
        byRel["src/app/issue/services/legacy-log.service.spec.ts"]?.map(
          (m) => m.ruleId,
        ),
      ).not.toContain("nest-boot/logger-no-direct-nestjs-import");
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("enforces subscribers/*.subscriber.ts naming and layer boundaries", async () => {
    const packageRoot = resolve(import.meta.dirname, "..");
    const cwd = mkdtempSync(join(packageRoot, ".eslint-app-subscribers-"));
    try {
      for (const dir of [
        "src/app/issue/controllers",
        "src/app/issue/entities",
        "src/app/issue/repositories",
        "src/app/issue/services",
        "src/app/issue/subscribers",
        "src/app/issue/tools",
      ]) {
        mkdirSync(join(cwd, dir), { recursive: true });
      }

      writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            experimentalDecorators: true,
            paths: { "@/*": ["./src/*"] },
          },
          include: ["src/**/*.ts"],
        }),
      );

      writeFileSync(
        join(cwd, "src/app/issue/entities/issue.entity.ts"),
        'import { BaseEntity } from "@nest-boot/database";\nexport class Issue extends BaseEntity {}\n',
      );
      writeFileSync(
        join(cwd, "src/app/issue/repositories/issue.repository.ts"),
        [
          'import { EntityRepository, Repository } from "@nest-boot/database";',
          "",
          'import { Issue } from "../entities/issue.entity.js";',
          "",
          "@Repository(Issue)",
          "export class IssueRepository extends EntityRepository<Issue> {}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/services/issue.service.ts"),
        "export class IssueService {}\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/controllers/issue.controller.ts"),
        "export class IssueController {}\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/tools/create-issue.tool.ts"),
        "export class CreateIssueTool {}\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/subscribers/issue-audit.subscriber.ts"),
        [
          'import { EntityManager, type EventSubscriber } from "@mikro-orm/core";',
          'import { Injectable } from "@nestjs/common";',
          "",
          'import { Issue } from "../entities/issue.entity.js";',
          'import { IssueRepository } from "../repositories/issue.repository.js";',
          'import { IssueService } from "../services/issue.service.js";',
          "",
          "@Injectable()",
          "export class IssueAuditSubscriber implements EventSubscriber {",
          "  constructor(",
          "    em: EntityManager,",
          "    private readonly issueRepository: IssueRepository,",
          "    private readonly issueService: IssueService,",
          "  ) {",
          "    em.getEventManager().registerSubscriber(this);",
          "  }",
          "",
          "  getSubscribedEntities() {",
          "    return [Issue];",
          "  }",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/subscribers/bad-subscriber.ts"),
        [
          'import type { EventSubscriber } from "@mikro-orm/core";',
          "",
          "export class BadSubscriber implements EventSubscriber {}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/subscribers/bad-layer.subscriber.ts"),
        [
          'import type { EventSubscriber } from "@mikro-orm/core";',
          "",
          'import { IssueController } from "../controllers/issue.controller.js";',
          'import { CreateIssueTool } from "../tools/create-issue.tool.js";',
          "",
          "export class BadLayerSubscriber implements EventSubscriber {",
          "  readonly controller?: IssueController;",
          "  readonly tool?: CreateIssueTool;",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/subscribers/plain.subscriber.ts"),
        "export class PlainSubscriber {}\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/reexport-layer.ts"),
        [
          'export { IssueController } from "./controllers/issue.controller.js";',
          'export { IssueAuditSubscriber } from "./subscribers/issue-audit.subscriber.js";',
          'export { CreateIssueTool } from "./tools/create-issue.tool.js";',
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/subscribers/bad-reexport.subscriber.ts"),
        [
          'import { IssueController, CreateIssueTool } from "../reexport-layer.js";',
          "",
          "export class BadReexportSubscriber {",
          "  readonly controller?: IssueController;",
          "  readonly tool?: CreateIssueTool;",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/controllers/bad-reexport.controller.ts"),
        [
          'import { IssueAuditSubscriber } from "../reexport-layer.js";',
          "",
          "export class BadReexportController {",
          "  readonly subscriber?: IssueAuditSubscriber;",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/services/misplaced-subscriber.service.ts"),
        [
          'import type { EventSubscriber } from "@mikro-orm/core";',
          "",
          'import { IssueAuditSubscriber } from "../subscribers/issue-audit.subscriber.js";',
          "",
          "export class MisplacedSubscriber implements EventSubscriber {",
          "  readonly existing?: IssueAuditSubscriber;",
          "}",
        ].join("\n") + "\n",
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      const results = await eslint.lintFiles([
        "src/app/issue/subscribers/issue-audit.subscriber.ts",
        "src/app/issue/subscribers/plain.subscriber.ts",
        "src/app/issue/subscribers/bad-subscriber.ts",
        "src/app/issue/subscribers/bad-layer.subscriber.ts",
        "src/app/issue/subscribers/bad-reexport.subscriber.ts",
        "src/app/issue/controllers/bad-reexport.controller.ts",
        "src/app/issue/services/misplaced-subscriber.service.ts",
      ]);
      const byRel = Object.fromEntries(
        results.map((res) => [
          res.filePath.slice(cwd.length + 1),
          res.messages,
        ]),
      );

      expect(
        byRel["src/app/issue/subscribers/issue-audit.subscriber.ts"]?.filter(
          (m) =>
            (m.ruleId?.startsWith("app-structure/") ?? false) ||
            (m.ruleId?.startsWith("check-file/") ?? false),
        ),
      ).toEqual([]);
      expect(byRel["src/app/issue/subscribers/plain.subscriber.ts"]).toEqual(
        [],
      );

      const badSubscriberRules =
        byRel["src/app/issue/subscribers/bad-subscriber.ts"]?.map(
          (m) => m.ruleId,
        ) ?? [];
      expect(badSubscriberRules).toContain(
        "check-file/filename-naming-convention",
      );
      expect(badSubscriberRules).toContain("app-structure/class-definition");

      const badLayerMessages =
        byRel["src/app/issue/subscribers/bad-layer.subscriber.ts"]?.filter(
          (m) => m.ruleId === "app-structure/dependencies",
        ) ?? [];
      expect(badLayerMessages).toHaveLength(2);

      expect(
        byRel["src/app/issue/subscribers/bad-reexport.subscriber.ts"],
      ).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/reexported-dependencies",
        }),
      );
      expect(
        byRel["src/app/issue/controllers/bad-reexport.controller.ts"],
      ).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/reexported-dependencies",
        }),
      );

      const misplacedMessages =
        byRel["src/app/issue/services/misplaced-subscriber.service.ts"] ?? [];
      expect(misplacedMessages).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/class-definition",
          message: expect.stringContaining(
            "subscribers/misplaced.subscriber.ts",
          ),
        }),
      );
      expect(misplacedMessages).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/dependencies",
        }),
      );
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("enforces app-structure/module-registration in root AppModule and feature modules", async () => {
    const packageRoot = resolve(import.meta.dirname, "..");
    const cwd = mkdtempSync(join(packageRoot, ".eslint-app-registration-"));
    try {
      mkdirSync(join(cwd, "node_modules/@nest-boot/config"), {
        recursive: true,
      });
      mkdirSync(join(cwd, "node_modules/@nest-boot/file"), {
        recursive: true,
      });
      mkdirSync(join(cwd, "node_modules/@nestjs/common"), {
        recursive: true,
      });
      mkdirSync(join(cwd, "src/app/issue"), { recursive: true });
      mkdirSync(join(cwd, "src/app/project"), { recursive: true });

      writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ private: true, type: "module" }),
      );
      writeFileSync(
        join(cwd, "tsconfig.json"),
        JSON.stringify({
          compilerOptions: {
            module: "NodeNext",
            moduleResolution: "NodeNext",
            experimentalDecorators: true,
            paths: { "@/*": ["./src/*"] },
          },
          include: ["src/**/*.ts"],
        }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nestjs/common/package.json"),
        JSON.stringify({ name: "@nestjs/common", types: "./index.d.ts" }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nestjs/common/index.d.ts"),
        [
          "export interface DynamicModule { module: new (...args: never[]) => unknown }",
          "export function Module(_metadata?: unknown): ClassDecorator { return () => {}; }",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "node_modules/@nest-boot/config/package.json"),
        JSON.stringify({ name: "@nest-boot/config", types: "./index.d.ts" }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nest-boot/config/index.d.ts"),
        [
          'import type { DynamicModule } from "@nestjs/common";',
          "export class ConfigModule {",
          "  static forRoot(_options?: Record<string, unknown>): DynamicModule { return { module: ConfigModule }; }",
          "  static forRootAsync(_options: Record<string, unknown>): DynamicModule { return { module: ConfigModule }; }",
          "}",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "node_modules/@nest-boot/file/package.json"),
        JSON.stringify({ name: "@nest-boot/file", types: "./index.d.ts" }),
      );
      writeFileSync(
        join(cwd, "node_modules/@nest-boot/file/index.d.ts"),
        [
          'import type { DynamicModule } from "@nestjs/common";',
          "export class FileModule {",
          "  static forRoot(_options?: Record<string, unknown>): DynamicModule { return { module: FileModule }; }",
          "}",
          "export class TenantModule { static forRoot(...args: [string]): DynamicModule; }",
          "export class RequiredModule { static forRoot(options: object): DynamicModule; }",
          "export class PlainModule { static forRoot: boolean; }",
          "export class WorkspaceFileModule {",
          "  static forFeature(_owners: unknown[]): DynamicModule { return { module: WorkspaceFileModule }; }",
          "}",
        ].join("\n"),
      );

      writeFileSync(
        join(cwd, "src/config-registration.ts"),
        [
          'import { ConfigModule } from "@nest-boot/config";',
          "export const ConfigDynamicModule = ConfigModule.forRootAsync({});",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/project/project.module.ts"),
        [
          'import { ConfigModule } from "@nest-boot/config";',
          'import { WorkspaceFileModule } from "@nest-boot/file";',
          'import { Module } from "@nestjs/common";',
          "class ExternalModule { static forRoot() { return ExternalModule; } }",
          "const tree = { forRoot() { return 1; } }; tree.forRoot();",
          "class TreeNode {}",
          "const nodes = { forRoot() { return TreeNode; } }; nodes.forRoot();",
          "declare const legacy: { forRoot(): any };",
          "const registered = legacy.forRoot();",
          "const catalog = { forRoot() { return { module: 'trees' }; } }; catalog.forRoot();",
          "const factory = { async forRootAsync() { return { module: ExternalModule }; } };",
          "factory.forRootAsync();",
          "@Module({ imports: [ConfigModule, WorkspaceFileModule.forFeature([]), registered, ExternalModule.forRoot()] })",
          "export class ProjectModule { static forRoot() { return ProjectModule; } }",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/issue.module.ts"),
        [
          'import { ConfigModule } from "@nest-boot/config";',
          'import { FileModule } from "@nest-boot/file";',
          'import { Module } from "@nestjs/common";',
          'import { ConfigDynamicModule } from "@/config-registration.js";',
          "@Module({ imports: [ConfigModule.forRootAsync({}), FileModule.forRoot({}), ConfigDynamicModule] })",
          "export class IssueModule {}",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/app.module.ts"),
        [
          'import { ConfigModule } from "@nest-boot/config";',
          'import { FileModule, WorkspaceFileModule } from "@nest-boot/file";',
          'import { Module } from "@nestjs/common";',
          'import { ConfigDynamicModule } from "@/config-registration.js";',
          'import { ProjectModule } from "@/app/project/project.module.js";',
          "@Module({ imports: [ConfigModule, FileModule.forRoot(), WorkspaceFileModule, ConfigDynamicModule, ProjectModule] })",
          "export class AppModule {}",
        ].join("\n"),
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      const results = await eslint.lintFiles([
        "src/app/app.module.ts",
        "src/app/project/project.module.ts",
        "src/app/issue.module.ts",
        "src/config-registration.ts",
      ]);
      const byRel = Object.fromEntries(
        results.map((res) => [
          res.filePath.slice(cwd.length + 1),
          res.messages.filter(
            (m) => m.ruleId === "app-structure/module-registration",
          ),
        ]),
      );

      const featurePath = "src/app/project/project.module.ts";
      const registrationSites = (
        messages: (typeof results)[number]["messages"],
      ) =>
        messages
          .filter((m) => m.ruleId === "app-structure/module-registration")
          .map((m) => /Register (.*?) in AppModule/.exec(m.message)?.[1]);
      expect(registrationSites(byRel[featurePath])).toEqual([
        "legacy.forRoot()",
        "factory.forRootAsync()",
        "ExternalModule.forRoot()",
      ]);
      const syntaxOnly = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: [
          {
            files: ["**/*.ts"],
            languageOptions: { parser: tsParser },
            plugins: { "app-structure": appStructure },
            rules: {
              "app-structure/module-registration": ["error", "feature"],
            },
          },
        ],
      });
      const [syntaxResult] = await syntaxOnly.lintFiles([featurePath]);
      expect(registrationSites(syntaxResult.messages)).toEqual([
        "legacy.forRoot()",
        "ExternalModule.forRoot()",
      ]);
      expect(
        byRel["src/config-registration.ts"].map((m) => m.messageId),
      ).toEqual(["disallowForRoot"]);
      const root = byRel["src/app/app.module.ts"];
      expect(root.map((m) => m.messageId)).toEqual(["requireForRoot"]);
      // ConfigDynamicModule already configures ConfigModule.
      expect(root[0].fix).toBeUndefined();
      const violations = byRel["src/app/issue.module.ts"];
      expect(violations.map((message) => message.messageId)).toEqual([
        "disallowForRoot",
        "disallowForRoot",
      ]);
      expect(violations.every((message) => !message.fix)).toBe(true);

      const path = join(cwd, "src/app/app.module.ts");
      const checkImports = async (
        imports: string,
        declaration = "",
        metadata = `{ imports: ${imports} }`,
      ) => {
        const [result] = await eslint.lintText(
          [
            'import { ConfigModule } from "@nest-boot/config";',
            'import { FileModule, TenantModule, RequiredModule, PlainModule } from "@nest-boot/file";',
            'import { Module } from "@nestjs/common";',
            declaration,
            `@Module(${metadata})`,
            "export class AppModule {}",
          ].join("\n"),
          { filePath: path },
        );
        return result.messages.filter(
          (m) => m.ruleId === "app-structure/module-registration",
        );
      };
      expect(await checkImports("[PlainModule]")).toEqual([]);
      expect(
        await checkImports(
          "getImports()",
          "declare function getImports(): unknown[];",
        ),
      ).toEqual([]);
      expect(
        await checkImports(
          "",
          "const metadata = { providers: [] };",
          "metadata",
        ),
      ).toEqual([]);
      expect(
        await checkImports(
          "",
          "declare function Local(): ClassDecorator; @Local() class Service {}",
          "{ providers: [Service] }",
        ),
      ).toEqual([]);
      const sharedMetadata = await checkImports(
        "",
        "const metadata = { imports: [ConfigModule] } as const;",
        "metadata",
      );
      expect(sharedMetadata.map((message) => message.messageId)).toEqual([
        "requireForRoot",
      ]);
      expect(sharedMetadata[0].fix).toBeUndefined();
      const direct = await checkImports(
        "[ConfigModule, FileModule.forRoot({})]",
      );
      expect(direct).toHaveLength(1);
      expect(direct[0].fix?.text).toBe(".forRoot()");
      for (const [imports, declaration] of [
        ["[ConfigModule, ConfigModule.forRoot({})]", ""],
        ["[ConfigModule, ConfigModule.forRootAsync({})]", ""],
        [
          "[FileModule, ConfigModule.forRootAsync({ imports: [FileModule.forRoot({})] })]",
          "",
        ],
        ["[ConfigModule, ,]", ""],
        ["[TenantModule]", ""],
        ["[RequiredModule]", ""],
        [
          "[ConfigModule, SharedModule]",
          "@Module({ imports: [ConfigModule.forRoot({})] }) class SharedModule {}",
        ],
        ["[...shared]", "const shared = [ConfigModule] as const;"],
        ["shared", "const shared = [ConfigModule];"],
        ["[ConfigModule, ...others]", "declare const others: unknown[];"],
      ]) {
        const messages = await checkImports(imports, declaration);
        expect(messages).toHaveLength(1);
        expect(messages[0].fix).toBeUndefined();
      }
    } finally {
      rmSync(cwd, { recursive: true, force: true });
    }
  });
});
