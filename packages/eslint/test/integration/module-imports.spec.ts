import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { ESLint } from "eslint";

import app from "../../src/app.js";

const cwd = await mkdtemp(join(tmpdir(), "nest-boot-app-imports-"));
afterAll(async () => {
  await rm(cwd, { recursive: true, force: true });
});

const lint = new ESLint({
  cwd,
  overrideConfigFile: true,
  overrideConfig: [
    ...app,
    { languageOptions: { parserOptions: { projectService: false } } },
  ],
  ruleFilter: ({ ruleId }) =>
    ruleId.startsWith("check-file/") ||
    ruleId === "app-structure/dependencies" ||
    ruleId === "no-restricted-imports" ||
    ruleId === "no-restricted-syntax",
});
const typedLint = new ESLint({
  cwd,
  overrideConfigFile: true,
  overrideConfig: app,
});

const authConfig = "src/app/common/utils/create-auth-options.util.ts";
const rootModule = "src/app/app.module.ts";
const projectFile = "src/app/project/services/project.service.ts";

// Import resolution needs real targets for both relative paths and @/ aliases.
beforeAll(async () => {
  const files: Record<string, string> = {
    "package.json": '{"type":"module"}',
    "tsconfig.json": JSON.stringify({
      compilerOptions: {
        module: "NodeNext",
        experimentalDecorators: true,
        paths: { "@/*": ["./src/*"] },
      },
      include: ["src"],
    }),
    [authConfig]: "export {};",
    [rootModule]: "export {};",
    [projectFile]: "export class ProjectService {}",
    "src/app/common/utils/require-workspace.util.ts": "export {};",
    "src/app/issue/issue.module.ts": "export class IssueModule {}",
    "src/app/issue/entities/issue.entity.ts": `import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import { ObjectType } from "@nest-boot/graphql";

@Entity()
@ObjectType({ description: "A tracked issue." })
export class Issue extends BaseEntity {}
`,
    "src/app/issue/repositories/issue.repository.ts":
      "export class IssueRepository {}",
    "src/app/issue/services/issue.service.ts": "export class IssueService {}",
    "src/app/issue/resolvers/issue.resolver.ts":
      "export class IssueResolver {}",
    "src/app/issue-status/subscribers/workspace-issue-statuses.subscriber.ts":
      "export class WorkspaceIssueStatusesSubscriber {}",
    "src/app/issue-status/resolvers/issue-status.resolver.ts":
      "export class IssueStatusResolver {}",
    "src/app/agent/repositories/agent-conversation.repository.ts":
      "export class AgentConversationRepository {}",
    "src/app/project/entities/project.entity.ts": "export class Project {}",
    "src/app/project/resolvers/project.resolver.ts":
      "export class ProjectResolver {}",
    "src/app/project/schedulers/project-retention.scheduler.ts":
      "export class ProjectRetentionScheduler {}",
    "src/reexports.ts": `export { ProjectResolver as Finder } from "@/app/project/resolvers/project.resolver.js";
export { Project } from "@/app/project/entities/project.entity.js";`,
  };
  await Promise.all(
    Object.entries(files).map(async ([file, source]) => {
      const path = join(cwd, file);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, source);
    }),
  );
});

describe("direct app imports", () => {
  it.each([
    [rootModule, "import '@/app/issue/issue.module.js';"],
    [rootModule, "import '@/app/common/utils/create-auth-options.util.js';"],
    [authConfig, "import('@/app/project/entities/project.entity.js');"],
    [projectFile, "import '@/app/common/utils/require-workspace.util.js';"],
    [
      "src/app/project/project.module.ts",
      "import './entities/project.entity.js';",
    ],
    [projectFile, "export * from '../entities/project.entity.js';"],
    [projectFile, "import '@nestjs/common';"],
  ])("allows %s to use %s", async (filePath, code) => {
    const [result] = await lint.lintText(code, { filePath });
    expect(result.messages).toEqual([]);
  });

  it("rejects the obsolete common alias", async () => {
    const [result] = await lint.lintText("import '@/common';", {
      filePath: projectFile,
    });
    expect(result.messages).toContainEqual(
      expect.objectContaining({ ruleId: "no-restricted-syntax" }),
    );
  });

  it.each([
    [rootModule, "./issue/issue.module.js"],
    [authConfig, "../../project/entities/project.entity.js"],
    [projectFile, "../../common/utils/require-workspace.util.js"],
    [projectFile, "@/app/project/entities/project.entity.js"],
    [projectFile, join(cwd, "src/app/project/entities/project.entity.ts")],
  ])(
    "enforces domain aliases and local relative imports in %s: %s",
    async (filePath, source) => {
      const [result] = await lint.lintText(`import '${source}';`, { filePath });
      expect(result.messages).toContainEqual(
        expect.objectContaining({ ruleId: "app-structure/dependencies" }),
      );
    },
  );

  it.each(["src/app/issue/index.ts", "src/app/project/entities/index.ts"])(
    "rejects a new barrel at %s",
    async (filePath) => {
      const [result] = await lint.lintText("export {};", { filePath });
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "check-file/no-index",
          messageId: "noIndex",
        }),
      );
    },
  );
});

describe("domain file locations", () => {
  it.each([
    ["controller", "controllers"],
    ["resolver", "resolvers"],
    ["processor", "processors"],
    ["job", "jobs"],
    ["job.spec", "jobs"],
    ["queue", "queues"],
    ["command", "commands"],
    ["scheduler", "schedulers"],
    ["repository", "repositories"],
    ["service", "services"],
    ["subscriber", "subscribers"],
    ["subscriber.spec", "subscribers"],
    ["entity", "entities"],
    ["enum", "enums"],
    ["enum.spec", "enums"],
    ["util", "utils"],
    ["util.spec", "utils"],
    ["dto", "dtos"],
    ["dto.spec", "dtos"],
    ["args", "dtos"],
    ["input", "dtos"],
    ["input.spec", "dtos"],
    ["object", "dtos"],
    ["object.spec", "dtos"],
    ["connection", "dtos"],
    ["connection.spec", "dtos"],
    ["args.spec", "dtos"],
    ["connection-definition", "connections"],
  ])("requires *.%s.ts in %s/", async (suffix, directory) => {
    const name = `sample.${suffix}.ts`;
    const [allowed] = await lint.lintText("export {};", {
      filePath: `src/app/issue/${directory}/${name}`,
    });
    expect(allowed.messages).toEqual([]);
    for (const folder of ["issue", "issue/other", directory]) {
      const [rejected] = await lint.lintText("export {};", {
        filePath: `src/app/${folder}/${name}`,
      });
      expect(rejected.messages).toMatchObject([
        { ruleId: "check-file/folder-match-with-fex" },
      ]);
    }
  });
  it.each([
    [
      "connections/issue-status.connection.ts",
      "check-file/folder-match-with-fex",
    ],
    [
      "connections/issue-status-connection.args.ts",
      "check-file/folder-match-with-fex",
    ],
    [
      "dtos/issue-status.connection-definition.ts",
      "check-file/folder-match-with-fex",
    ],
  ])("rejects %s", async (path, ruleId) => {
    const [result] = await lint.lintText("export {};", {
      filePath: `src/app/issue-status/${path}`,
    });
    expect(result.messages).toContainEqual(expect.objectContaining({ ruleId }));
  });

  it.each([
    "controllers",
    "resolvers",
    "processors",
    "jobs",
    "queues",
    "commands",
    "schedulers",
    "repositories",
    "services",
    "subscribers",
    "entities",
    "enums",
    "utils",
    "dtos",
    "connections",
  ])("checks filenames inside %s/", async (directory) => {
    for (const name of ["sample.ts", "sample.spec.ts"]) {
      const [result] = await lint.lintText("export {};", {
        filePath: `src/app/project/${directory}/${name}`,
      });
      expect(result.messages).toMatchObject([
        { ruleId: "check-file/filename-naming-convention" },
      ]);
    }
  });

  it("allows a GraphQL object backed by an entity in entities/", async () => {
    const [result] = await typedLint.lintFiles([
      "src/app/issue/entities/issue.entity.ts",
    ]);
    expect(result.messages).toEqual([]);
  });

  it("rejects enum declarations in an entity file", async () => {
    const [result] = await lint.lintText("export enum Example { FIRST }", {
      filePath: "src/app/issue-status/entities/issue-status.entity.ts",
    });
    expect(result.messages).toContainEqual(
      expect.objectContaining({ ruleId: "no-restricted-syntax" }),
    );
  });
});

describe("application layers", () => {
  it.each([
    [
      "src/app/issue/entities/issue.entity.ts",
      "import { IssueRepository } from '../repositories/issue.repository.js';",
    ],
    [
      "src/app/issue/entities/issue.entity.ts",
      "import { IssueService } from '../services/issue.service.js';",
    ],
    [
      "src/app/project/dtos/project.connection.ts",
      "import type { IssueResolver } from '@/app/issue/resolvers/issue.resolver.js';",
    ],
  ])(
    "rejects dependencies on higher layers in %s",
    async (filePath, source) => {
      const [result] = await lint.lintText(source, { filePath });
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          ruleId: "app-structure/dependencies",
          message: expect.stringContaining("An entity or DTO cannot import"),
        }),
      );
    },
  );

  it.each([
    [
      "src/app/issue/resolvers/issue.resolver.ts",
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      "Access the database through a service.",
    ],
    [
      "src/app/issue/repositories/issue.repository.ts",
      "import { IssueService } from '../services/issue.service.js';",
      "A repository cannot import",
    ],
    [
      "src/app/issue/repositories/issue.repository.ts",
      "import type { IssueResolver } from '../resolvers/issue.resolver.js';",
      "A repository cannot import",
    ],
    [
      "src/app/issue/utils/prepare-issue-args.util.ts",
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      "move persistence queries to a custom EntityRepository",
    ],
    [
      "src/app/issue/enums/issue-priority.enum.ts",
      "import { IssueService } from '../services/issue.service.js';",
      "move persistence queries to a custom EntityRepository",
    ],
    [
      "src/app/common/schemas/tool-pagination.schema.ts",
      "import { IssueService } from '@/app/issue/services/issue.service.js';",
      "move persistence queries to a custom EntityRepository",
    ],
    [
      "src/app/common/interfaces/pagination.interface.ts",
      "import type { IssueService } from '@/app/issue/services/issue.service.js';",
      "move persistence queries to a custom EntityRepository",
    ],
    [
      "src/app/agent/types/agent-tool.type.ts",
      "import type { AgentConversationRepository } from '../repositories/agent-conversation.repository.js';",
      "move persistence queries to a custom EntityRepository",
    ],
    [
      "src/app/issue/connections/issue.connection-definition.ts",
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      "move persistence queries to a custom EntityRepository",
    ],
    [
      "src/app/issue/tools/create-issue.tool.ts",
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      "Delegate persistence to a domain service",
    ],
    [
      "src/app/issue-status/services/issue-status.service.ts",
      "import { WorkspaceIssueStatusesSubscriber } from '../subscribers/workspace-issue-statuses.subscriber.js';",
      "A service cannot import a subscriber",
    ],
    [
      "src/app/issue-status/subscribers/workspace-issue-statuses.subscriber.ts",
      "import { IssueStatusResolver } from '../resolvers/issue-status.resolver.js';",
      "A subscriber cannot import",
    ],
  ])("enforces layer direction in %s", async (filePath, source, message) => {
    const [result] = await lint.lintText(source, { filePath });
    expect(result.messages).toContainEqual(
      expect.objectContaining({
        ruleId: "app-structure/dependencies",
        message: expect.stringContaining(message),
      }),
    );
  });

  it("allows an entity to reference a model from another domain", async () => {
    const [result] = await lint.lintText(
      "import { Project } from '@/app/project/entities/project.entity.js';",
      { filePath: "src/app/issue/entities/issue.entity.ts" },
    );
    expect(result.messages).toEqual([]);
  });

  it.each([
    ["import { EntityManager as Manager } from '@mikro-orm/core';", true],
    ["import type { SqlEntityRepository } from '@mikro-orm/sql';", true],
    ["import { InjectRepository } from '@nest-boot/database';", true],
    [
      "import { EntityRepository, Repository } from '@nest-boot/database';",
      true,
    ],
    ["import type { FilterQuery } from '@mikro-orm/core';", false],
  ])("checks ORM imports in entry files: %s", async (source, restricted) => {
    const [result] = await lint.lintText(source, {
      filePath: "src/app/project/resolvers/project.resolver.ts",
    });
    expect(result.fatalErrorCount).toBe(0);
    expect(
      result.messages.some(({ ruleId }) => ruleId === "no-restricted-imports"),
    ).toBe(restricted);
  });

  it.each([
    "void import('@mikro-orm/core');",
    "void import(`@nest-boot/database`);",
    "IssueConnection.find({ first: 10 });",
    "IssueConnection.count({});",
    "IssueCommentConnection.findByParent(issue, 'comments', { first: 10 });",
    "IssueCommentConnection.countByParent(issue, 'comments', {});",
  ])("rejects direct persistence in entries: %s", async (source) => {
    const [result] = await lint.lintText(source, {
      filePath: "src/app/project/schedulers/project-retention.scheduler.ts",
    });
    expect(result.messages).toMatchObject([{ ruleId: "no-restricted-syntax" }]);
  });

  it("allows schedulers to use a service and rejects direct ORM access", async () => {
    const [result] = await lint.lintText(
      "import { ProjectService } from '../services/project.service.js';\nimport { EntityManager } from '@mikro-orm/core';",
      { filePath: "src/app/project/schedulers/project-retention.scheduler.ts" },
    );
    expect(result.messages).toMatchObject([
      { line: 2, ruleId: "no-restricted-imports" },
    ]);
  });

  it.each([
    "src/app/issue/utils/prepare-issue-args.util.ts",
    "src/app/issue/tools/create-issue.tool.ts",
    "src/app/agent/agents/workspace.agent.ts",
  ])(
    "rejects ORM imports and direct connection queries in pure utils and Mastra providers (%s)",
    async (filePath) => {
      const [staticResult] = await lint.lintText(
        "import { EntityManager } from '@mikro-orm/core';\nIssueConnection.find({ first: 10 });",
        { filePath },
      );
      expect(staticResult.messages).toEqual([
        expect.objectContaining({
          line: 1,
          ruleId: "no-restricted-imports",
        }),
        expect.objectContaining({
          line: 2,
          ruleId: "no-restricted-syntax",
        }),
      ]);

      const [dynamicResult] = await lint.lintText(
        "void import('@mikro-orm/core');",
        { filePath },
      );
      expect(dynamicResult.messages).toMatchObject([
        { ruleId: "no-restricted-syntax" },
      ]);
    },
  );

  it("requires QueueModule when a feature module provides a queue", async () => {
    const [result] = await typedLint.lintText(
      `import { BaseQueue, Queue } from "@nest-boot/queue";
      import { Module } from "@nestjs/common";

      @Queue() class IssueQueue extends BaseQueue {}
      @Module({ providers: [IssueQueue] })
      export class IssueModule {}`,
      { filePath: "src/app/issue/issue.module.ts" },
    );
    expect(result.messages).toContainEqual(
      expect.objectContaining({
        ruleId: "nest-boot/queue-require-module-import",
        messageId: "missingQueueModuleImport",
      }),
    );
  });
});

describe("service imports", () => {
  it("checks direct imports and symbols behind a re-export", async () => {
    const [result] = await typedLint.lintText(
      [
        "import { ProjectResolver } from '../resolvers/project.resolver.js';",
        "import type { ProjectRetentionScheduler } from '../schedulers/project-retention.scheduler.js';",
        "import { Finder as Alias } from '../../../reexports.js';",
        "import * as project from '../../../reexports.js';",
        "void import('../../../reexports.js');",
        "import { Project } from '../../../reexports.js';",
        "import { IssueService } from '@/app/issue/services/issue.service.js';",
      ].join("\n"),
      { filePath: projectFile },
    );
    expect(result.fatalErrorCount).toBe(0);
    const direct = result.messages.filter(
      ({ ruleId }) => ruleId === "app-structure/dependencies",
    );
    expect(direct.map(({ line }) => line)).toEqual([1, 2]);
    const violations = result.messages.filter(
      ({ ruleId }) => ruleId === "app-structure/reexported-dependencies",
    );
    expect(violations.map(({ line }) => line)).toEqual([3, 4, 5]);
  });
});
