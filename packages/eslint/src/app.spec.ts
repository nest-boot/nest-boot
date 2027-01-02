import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import tsParser from "@typescript-eslint/parser";
import { ESLint } from "eslint";

import app from "./app.js";
import { appStructure } from "./app-structure/index.js";
import structure from "./app-structure-config.js";
import { createCommonConfig } from "./common.js";

describe("@nest-boot/eslint/app", () => {
  it("inherits base, recommended plugin rules, migration ignores, and app structure configurations in order", () => {
    expect(app).toEqual([
      { ignores: ["src/database/migrations/**"] },
      ...createCommonConfig("app"),
      ...structure,
    ]);
  });

  it("recognizes job and queue declarations in the domain layout", async () => {
    const lint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ["**/*.ts"],
          languageOptions: { parser: tsParser },
          plugins: { "app-structure": appStructure },
          rules: { "app-structure/class-definition": "error" },
        },
      ],
    });
    const job =
      'import {Job as DefineJob} from "@nest-boot/queue"; @DefineJob(FileQueue) export class ImportFileJob {}';
    for (const [file, source] of [
      ["jobs/import-file.job.ts", job],
      [
        "queues/file.queue.ts",
        'import { Queue } from "@nest-boot/queue"; @Queue() export class FileQueue {}',
      ],
      [
        "services/oauth.service.ts",
        'import { Injectable } from "@nestjs/common"; @Injectable() export class OAuthService {}',
      ],
      [
        "resolvers/graphql.resolver.ts",
        'import { Resolver } from "@nest-boot/graphql"; @Resolver() export class GraphQLResolver {}',
      ],
      [
        "services/s3.service.ts",
        'import { Injectable } from "@nestjs/common"; @Injectable() export class S3Service {}',
      ],
      [
        "embeddables/postal-address.embeddable.ts",
        'import { Embeddable } from "@mikro-orm/decorators/legacy"; import { ObjectType } from "@nest-boot/graphql"; @ObjectType() @Embeddable() export class PostalAddress {}',
      ],
    ]) {
      const [result] = await lint.lintText(source, {
        filePath: "src/app/file/" + file,
      });
      expect(result.messages).toEqual([]);
    }
    const [wrong] = await lint.lintText(job, {
      filePath: "src/app/file/jobs/import-file-job.ts",
    });
    expect(wrong.messages).toContainEqual(
      expect.objectContaining({ messageId: "file" }),
    );
    const [wrongOauth] = await lint.lintText(
      'import { Injectable } from "@nestjs/common"; @Injectable() export class OAuthService {}',
      { filePath: "src/app/auth/services/o-auth.service.ts" },
    );
    expect(wrongOauth.messages).toContainEqual(
      expect.objectContaining({
        messageId: "file",
        message: "Declare OAuthService in services/oauth.service.ts.",
      }),
    );
    const [misplacedEmbeddable] = await lint.lintText(
      'import { Embeddable } from "@mikro-orm/decorators/legacy"; import { ObjectType } from "@nest-boot/graphql"; @ObjectType() @Embeddable() export class PostalAddress {}',
      { filePath: "src/app/customer/entities/postal-address.entity.ts" },
    );
    expect(misplacedEmbeddable.messages).toContainEqual(
      expect.objectContaining({
        messageId: "file",
        message:
          "Declare PostalAddress in embeddables/postal-address.embeddable.ts.",
      }),
    );
    const [missingOauthResolver] = await lint.lintText("export {};", {
      filePath: "src/app/auth/resolvers/oauth.resolver.ts",
    });
    expect(missingOauthResolver.messages).toContainEqual(
      expect.objectContaining({
        messageId: "missing",
        message: "Declare the resolver class OAuthResolver in this file.",
      }),
    );
    const [missingOauthUtil] = await lint.lintText("export {};", {
      filePath: "src/app/auth/utils/create-oauth-token.util.ts",
    });
    expect(missingOauthUtil.messages).toContainEqual(
      expect.objectContaining({
        messageId: "utilMissing",
        message: "Declare the utility function createOAuthToken in this file.",
      }),
    );

    const moduleLint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: [
        {
          files: ["**/*.ts"],
          languageOptions: { parser: tsParser },
          plugins: { "app-structure": appStructure },
          rules: {
            "app-structure/class-definition": "error",
            "app-structure/module-definition": "error",
          },
        },
      ],
    });
    for (const [filePath, source] of [
      [
        "src/app/oauth/oauth.module.ts",
        'import { Module } from "@nestjs/common"; @Module({}) export class OAuthModule {}',
      ],
      [
        "src/app/oauth/oauth.module.ts",
        'import { Module } from "@nestjs/common"; @Module({}) export class OauthModule {}',
      ],
      [
        "src/app/graphql/graphql.module.ts",
        'import { Module } from "@nestjs/common"; @Module({}) export class GraphQLModule {}',
      ],
      [
        "src/app/graphql/graphql.module.ts",
        'import { Module } from "@nestjs/common"; @Module({}) export class GraphqlModule {}',
      ],
    ]) {
      const [result] = await moduleLint.lintText(source, { filePath });
      expect(result.messages).toEqual([]);
    }
    for (const source of [
      'import { Module } from "@nestjs/common"; @Module({}) export class OtherModule {}',
      'import { Module } from "@nestjs/common"; @Module({}) export default class {}',
    ]) {
      const [result] = await moduleLint.lintText(source, {
        filePath: "src/app/oauth/oauth.module.ts",
      });
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/module-definition",
          messageId: "name",
          message: "Name the Nest module class OAuthModule.",
        }),
      );
    }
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
        join(cwd, "src/database/migration.spec.ts"),
        "export const migrationSpec = true;\n",
      );
      writeFileSync(
        join(cwd, "src/database/migration.test.ts"),
        "export const migrationTest = true;\n",
      );

      const eslint = new ESLint({
        cwd,
        overrideConfigFile: true,
        overrideConfig: app,
      });

      const results = await eslint.lintFiles([
        "src/database/migration.spec.ts",
        "src/database/migration.test.ts",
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

  it("seals utils/ and Mastra provider layer boundaries and blocks @nestjs/common Logger in app sources", async () => {
    const packageRoot = resolve(import.meta.dirname, "..");
    const cwd = mkdtempSync(join(packageRoot, ".eslint-app-boundaries-"));
    try {
      for (const dir of [
        "src/app/issue/controllers",
        "src/app/issue/embeddables",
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
        join(cwd, "src/app/issue/embeddables/issue-meta.embeddable.ts"),
        [
          'import { t } from "@mikro-orm/core";',
          'import { Embeddable, Property } from "@mikro-orm/decorators/legacy";',
          "",
          "@Embeddable()",
          "export class IssueMeta {",
          "  @Property({ type: t.string })",
          "  source!: string;",
          "}",
        ].join("\n") + "\n",
      );
      writeFileSync(
        join(cwd, "src/app/issue/embeddables/impure-meta.embeddable.ts"),
        [
          'import { Embeddable } from "@mikro-orm/decorators/legacy";',
          "",
          'import { IssueService } from "../services/issue.service.js";',
          "",
          "@Embeddable()",
          "export class ImpureMeta {",
          "  private readonly service?: IssueService;",
          "}",
        ].join("\n") + "\n",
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
        join(cwd, "src/app/issue/embeddables/base-issue-meta.embeddable.ts"),
        "export abstract class BaseIssueMeta {}\n",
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
          'import { IssueController } from "../controllers/issue.controller.js";',
          'import { IssueRepository } from "../repositories/issue.repository.js";',
          'import { IssueService } from "../services/issue.service.js";',
          "export function impureQuery(",
          "  em: EntityManager,",
          "  repo: IssueRepository,",
          "  service: IssueService,",
          "  controller: IssueController,",
          "): number {",
          "  return [em, repo, service, controller].length;",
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
        "src/app/issue/embeddables/base-issue-meta.embeddable.ts",
        "src/app/issue/embeddables/issue-meta.embeddable.ts",
        "src/app/issue/embeddables/impure-meta.embeddable.ts",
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

      expect(
        byRel["src/app/issue/embeddables/base-issue-meta.embeddable.ts"],
      ).toEqual([]);
      expect(
        byRel["src/app/issue/embeddables/issue-meta.embeddable.ts"],
      ).toEqual([]);
      expect(
        byRel["src/app/issue/embeddables/impure-meta.embeddable.ts"]?.map(
          (m) => m.ruleId,
        ),
      ).toContain("app-structure/dependencies");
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
      ).toHaveLength(1);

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
        "export declare class ConfigModule {}",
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
          "  static forRoot(options?: Record<string, unknown>): DynamicModule;",
          "  static forRootAsync(options: Record<string, unknown>): DynamicModule;",
          "  static forFeature(entities: unknown[]): DynamicModule;",
          "}",
          "export class TenantModule { static forRoot(...args: [string]): DynamicModule; }",
          "export class RequiredModule { static forRoot(options: object): DynamicModule; }",
          "export class PlainModule { static forRoot: boolean; }",
          "export class WorkspaceFileModule {}",
        ].join("\n"),
      );

      writeFileSync(
        join(cwd, "src/file-registration.ts"),
        [
          'import { FileModule } from "@nest-boot/file";',
          "export const FileDynamicModule = FileModule.forRootAsync({ useFactory: () => ({}) });",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/project/project.module.ts"),
        [
          'import { ConfigModule } from "@nest-boot/config";',
          'import { FileModule } from "@nest-boot/file";',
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
          "@Module({ imports: [ConfigModule, FileModule, FileModule.forFeature([]), registered, ExternalModule.forRoot()] })",
          "export class ProjectModule { static forRoot() { return ProjectModule; } }",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/issue.module.ts"),
        [
          'import { FileModule, RequiredModule } from "@nest-boot/file";',
          'import { Module } from "@nestjs/common";',
          'import { FileDynamicModule } from "@/file-registration.js";',
          "@Module({ imports: [FileModule.forRootAsync({ useFactory: () => ({}) }), RequiredModule.forRoot({}), FileDynamicModule] })",
          "export class IssueModule {}",
        ].join("\n"),
      );
      writeFileSync(
        join(cwd, "src/app/app.module.ts"),
        [
          'import { ConfigModule } from "@nest-boot/config";',
          'import { FileModule, WorkspaceFileModule } from "@nest-boot/file";',
          'import { Module } from "@nestjs/common";',
          'import { FileDynamicModule } from "@/file-registration.js";',
          'import { ProjectModule } from "@/app/project/project.module.js";',
          "@Module({ imports: [ConfigModule, FileModule, WorkspaceFileModule, FileDynamicModule, ProjectModule] })",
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
        "src/file-registration.ts",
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
      expect(byRel["src/file-registration.ts"].map((m) => m.messageId)).toEqual(
        ["disallowForRoot"],
      );
      const root = byRel["src/app/app.module.ts"];
      expect(root.map((m) => m.messageId)).toEqual(["requireForRoot"]);
      // FileDynamicModule already configures FileModule.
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
      expect(await checkImports("[ConfigModule]")).toEqual([]);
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
        "const metadata = { imports: [FileModule] } as const;",
        "metadata",
      );
      expect(sharedMetadata.map((message) => message.messageId)).toEqual([
        "requireForRoot",
      ]);
      expect(sharedMetadata[0].fix).toBeUndefined();
      const direct = await checkImports(
        "[FileModule, RequiredModule.forRoot({})]",
      );
      expect(direct).toHaveLength(1);
      expect(direct[0].fix?.text).toBe(".forRoot()");
      for (const [imports, declaration] of [
        ["[FileModule, FileModule.forRoot({})]", ""],
        ["[FileModule, FileModule.forRootAsync({})]", ""],
        [
          "[FileModule, RequiredModule.forRoot({ imports: [FileModule.forRoot({})] })]",
          "",
        ],
        ["[FileModule, ,]", ""],
        ["[TenantModule]", ""],
        ["[RequiredModule]", ""],
        [
          "[FileModule, SharedModule]",
          "@Module({ imports: [FileModule.forRoot({})] }) class SharedModule {}",
        ],
        ["[...shared]", "const shared = [FileModule] as const;"],
        ["shared", "const shared = [FileModule];"],
        ["[FileModule, ...others]", "declare const others: unknown[];"],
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
