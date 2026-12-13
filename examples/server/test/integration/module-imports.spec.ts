import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

import exampleConfig from '../../eslint.config.mjs';

const cwd = fileURLToPath(new URL('../../', import.meta.url));
const typedLint = new ESLint({ cwd });
const config = await typedLint.calculateConfigForFile('src/app/app.module.ts');
const lint = new ESLint({
  cwd,
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.ts'],
      languageOptions: { parser: config.languageOptions.parser },
      plugins: { 'nest-boot': config.plugins['nest-boot'] },
    },
    // Synthetic files exercise syntax and layout. typedLint covers type-aware rules.
    ...exampleConfig
      .filter(({ name }) => name?.startsWith('@nest-boot/eslint/app/'))
      .map((config) => ({
        ...config,
        rules: Object.fromEntries(
          Object.entries(config.rules ?? {}).filter(
            ([id]) =>
              id.startsWith('check-file/') ||
              [
                'app-structure/dependencies',
                'no-restricted-imports',
                'no-restricted-syntax',
                'nest-boot/logger-no-direct-nestjs-import',
              ].includes(id),
          ),
        ),
      })),
  ],
});

const authConfig = 'src/app/common/utils/create-auth-options.util.ts';
const rootModule = 'src/app/app.module.ts';
const projectFile = 'src/app/project/services/project.service.ts';

describe('direct app imports', () => {
  it.each([
    [rootModule, "import '@/app/issue/issue.module.js';"],
    [rootModule, "import '@/app/common/utils/create-auth-options.util.js';"],
    [authConfig, "import('@/app/project/entities/project.entity.js');"],
    [projectFile, "import '@/app/common/utils/require-workspace.util.js';"],
    [
      'src/app/project/project.module.ts',
      "import './entities/project.entity.js';",
    ],
    [projectFile, "export * from '../entities/project.entity.js';"],
    [projectFile, "import '@nestjs/common';"],
  ])('allows %s to use %s', async (filePath, code) => {
    const [result] = await lint.lintText(code, { filePath });
    expect(result.messages).toEqual([]);
  });

  it('rejects the obsolete common alias', async () => {
    const [result] = await lint.lintText("import '@/common';", {
      filePath: projectFile,
    });
    expect(result.messages).toContainEqual(
      expect.objectContaining({ ruleId: 'no-restricted-syntax' }),
    );
  });

  it.each([
    [rootModule, './issue/issue.module.js'],
    [authConfig, '../../project/entities/project.entity.js'],
    [projectFile, '../../common/utils/require-workspace.util.js'],
    [projectFile, '@/app/project/entities/project.entity.js'],
    [projectFile, join(cwd, 'src/app/project/entities/project.entity.ts')],
  ])(
    'enforces domain aliases and local relative imports in %s: %s',
    async (filePath, source) => {
      const [result] = await lint.lintText(`import '${source}';`, { filePath });
      expect(result.messages).toContainEqual(
        expect.objectContaining({ ruleId: 'app-structure/dependencies' }),
      );
    },
  );

  it.each(['src/app/issue/index.ts', 'src/app/project/entities/index.ts'])(
    'rejects a new barrel at %s',
    async (filePath) => {
      const [result] = await lint.lintText('export {};', { filePath });
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          ruleId: 'check-file/no-index',
          messageId: 'noIndex',
        }),
      );
    },
  );
});

describe('domain file locations', () => {
  it.each([
    ['controller', 'controllers'],
    ['resolver', 'resolvers'],
    ['processor', 'processors'],
    ['job', 'jobs'],
    ['job.spec', 'jobs'],
    ['queue', 'queues'],
    ['command', 'commands'],
    ['scheduler', 'schedulers'],
    ['repository', 'repositories'],
    ['service', 'services'],
    ['subscriber', 'subscribers'],
    ['subscriber.spec', 'subscribers'],
    ['entity', 'entities'],
    ['enum', 'enums'],
    ['enum.spec', 'enums'],
    ['util', 'utils'],
    ['util.spec', 'utils'],
    ['dto', 'dtos'],
    ['dto.spec', 'dtos'],
    ['args', 'dtos'],
    ['input', 'dtos'],
    ['input.spec', 'dtos'],
    ['object', 'dtos'],
    ['object.spec', 'dtos'],
    ['connection', 'dtos'],
    ['connection.spec', 'dtos'],
    ['args.spec', 'dtos'],
    ['connection-definition', 'connections'],
  ])('requires *.%s.ts in %s/', async (suffix, directory) => {
    const name = `sample.${suffix}.ts`;
    const [allowed] = await lint.lintText('export {};', {
      filePath: `src/app/issue/${directory}/${name}`,
    });
    expect(allowed.messages).toEqual([]);
    for (const folder of ['issue', 'issue/other', directory]) {
      const [rejected] = await lint.lintText('export {};', {
        filePath: `src/app/${folder}/${name}`,
      });
      expect(rejected.messages).toMatchObject([
        { ruleId: 'check-file/folder-match-with-fex' },
      ]);
    }
  });
  it.each([
    [
      'connections/issue-status.connection.ts',
      'check-file/folder-match-with-fex',
    ],
    [
      'connections/issue-status-connection.args.ts',
      'check-file/folder-match-with-fex',
    ],
    [
      'dtos/issue-status.connection-definition.ts',
      'check-file/folder-match-with-fex',
    ],
  ])('rejects %s', async (path, ruleId) => {
    const [result] = await lint.lintText('export {};', {
      filePath: `src/app/issue-status/${path}`,
    });
    expect(result.messages).toContainEqual(expect.objectContaining({ ruleId }));
  });

  it.each([
    'controllers',
    'resolvers',
    'processors',
    'jobs',
    'queues',
    'commands',
    'schedulers',
    'repositories',
    'services',
    'subscribers',
    'entities',
    'enums',
    'utils',
    'dtos',
    'connections',
  ])('checks filenames inside %s/', async (directory) => {
    for (const name of ['sample.ts', 'sample.spec.ts']) {
      const [result] = await lint.lintText('export {};', {
        filePath: `src/app/project/${directory}/${name}`,
      });
      expect(result.messages).toMatchObject([
        { ruleId: 'check-file/filename-naming-convention' },
      ]);
    }
  });

  it('allows a GraphQL object backed by an entity in entities/', async () => {
    const [result] = await typedLint.lintFiles([
      'src/app/issue/entities/issue.entity.ts',
    ]);
    expect(result.messages).toEqual([]);
  }, 90_000);

  it('rejects enum declarations in an entity file', async () => {
    const [result] = await typedLint.lintText('export enum Example { FIRST }', {
      filePath: 'src/app/issue-status/entities/issue-status.entity.ts',
    });
    expect(result.messages).toContainEqual(
      expect.objectContaining({ ruleId: 'no-restricted-syntax' }),
    );
  }, 90_000);
});

describe('application layers', () => {
  it.each([
    [
      'src/app/issue/entities/issue.entity.ts',
      "import { IssueRepository } from '../repositories/issue.repository.js';",
    ],
    [
      'src/app/issue/entities/issue.entity.ts',
      "import { IssueService } from '../services/issue.service.js';",
    ],
    [
      'src/app/project/dtos/project.connection.ts',
      "import type { IssueResolver } from '@/app/issue/resolvers/issue.resolver.js';",
    ],
  ])(
    'rejects dependencies on higher layers in %s',
    async (filePath, source) => {
      const [result] = await lint.lintText(source, { filePath });
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          ruleId: 'app-structure/dependencies',
          message: expect.stringContaining('An entity or DTO cannot import'),
        }),
      );
    },
  );

  it.each([
    [
      'src/app/issue/resolvers/issue.resolver.ts',
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      'Access the database through a service.',
    ],
    [
      'src/app/issue/repositories/issue.repository.ts',
      "import { IssueService } from '../services/issue.service.js';",
      'A repository cannot import',
    ],
    [
      'src/app/issue/repositories/issue.repository.ts',
      "import type { IssueResolver } from '../resolvers/issue.resolver.js';",
      'A repository cannot import',
    ],
    [
      'src/app/issue/utils/prepare-issue-args.util.ts',
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      'move persistence queries to a custom EntityRepository',
    ],
    [
      'src/app/issue/enums/issue-priority.enum.ts',
      "import { IssueService } from '../services/issue.service.js';",
      'move persistence queries to a custom EntityRepository',
    ],
    [
      'src/app/common/schemas/tool-pagination.schema.ts',
      "import { IssueService } from '@/app/issue/services/issue.service.js';",
      'move persistence queries to a custom EntityRepository',
    ],
    [
      'src/app/common/interfaces/pagination.interface.ts',
      "import type { IssueService } from '@/app/issue/services/issue.service.js';",
      'move persistence queries to a custom EntityRepository',
    ],
    [
      'src/app/agent/types/agent-tool.type.ts',
      "import type { AgentConversationRepository } from '../repositories/agent-conversation.repository.js';",
      'move persistence queries to a custom EntityRepository',
    ],
    [
      'src/app/issue/connections/issue.connection-definition.ts',
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      'move persistence queries to a custom EntityRepository',
    ],
    [
      'src/app/issue/tools/create-issue.tool.ts',
      "import { IssueRepository } from '../repositories/issue.repository.js';",
      'Delegate persistence to a domain service',
    ],
    [
      'src/app/issue-status/services/issue-status.service.ts',
      "import { WorkspaceIssueStatusesSubscriber } from '../subscribers/workspace-issue-statuses.subscriber.js';",
      'A service cannot import a subscriber',
    ],
    [
      'src/app/issue-status/subscribers/workspace-issue-statuses.subscriber.ts',
      "import { IssueStatusResolver } from '../resolvers/issue-status.resolver.js';",
      'A subscriber cannot import',
    ],
  ])('enforces layer direction in %s', async (filePath, source, message) => {
    const [result] = await lint.lintText(source, { filePath });
    expect(result.messages).toContainEqual(
      expect.objectContaining({
        ruleId: 'app-structure/dependencies',
        message: expect.stringContaining(message),
      }),
    );
  });

  it('allows an entity to reference a model from another domain', async () => {
    const [result] = await lint.lintText(
      "import { Project } from '@/app/project/entities/project.entity.js';",
      { filePath: 'src/app/issue/entities/issue.entity.ts' },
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
    [
      "import { ConnectionManager } from '@nest-boot/graphql-connection';",
      true,
    ],
    ["import type { FilterQuery } from '@mikro-orm/core';", false],
  ])('checks ORM imports in entry files: %s', async (source, restricted) => {
    const [result] = await lint.lintText(source, {
      filePath: 'src/app/project/resolvers/project.resolver.ts',
    });
    expect(result.fatalErrorCount).toBe(0);
    expect(
      result.messages.some(({ ruleId }) => ruleId === 'no-restricted-imports'),
    ).toBe(restricted);
  });

  it.each([
    "void import('@mikro-orm/core');",
    'void import(`@nest-boot/database`);',
    "void import('@nest-boot/graphql-connection');",
  ])('rejects dynamically loading database APIs: %s', async (source) => {
    const [result] = await lint.lintText(source, {
      filePath: 'src/app/project/schedulers/project-retention.scheduler.ts',
    });
    expect(result.messages).toMatchObject([{ ruleId: 'no-restricted-syntax' }]);
  });

  it('allows schedulers to use a service and rejects direct ORM access', async () => {
    const [result] = await lint.lintText(
      "import { ProjectService } from '../services/project.service.js';\nimport { EntityManager } from '@mikro-orm/core';",
      { filePath: 'src/app/project/schedulers/project-retention.scheduler.ts' },
    );
    expect(result.messages).toMatchObject([
      { line: 2, ruleId: 'no-restricted-imports' },
    ]);
  });

  it.each([
    'src/app/issue/utils/prepare-issue-args.util.ts',
    'src/app/issue/tools/create-issue.tool.ts',
    'src/app/agent/agents/workspace.agent.ts',
  ])(
    'rejects direct ORM and ConnectionManager imports in pure utils and Mastra providers (%s)',
    async (filePath) => {
      const [staticResult] = await lint.lintText(
        "import { EntityManager } from '@mikro-orm/core';\nimport { ConnectionManager } from '@nest-boot/graphql-connection';",
        { filePath },
      );
      expect(staticResult.messages).toEqual([
        expect.objectContaining({
          line: 1,
          ruleId: 'no-restricted-imports',
        }),
        expect.objectContaining({
          line: 2,
          ruleId: 'no-restricted-imports',
        }),
      ]);

      const [dynamicResult] = await lint.lintText(
        "void import('@mikro-orm/core');",
        { filePath },
      );
      expect(dynamicResult.messages).toMatchObject([
        { ruleId: 'no-restricted-syntax' },
      ]);
    },
  );

  it('rejects Logger imports from @nestjs/common in app sources while allowing tests', async () => {
    const [appResult] = await lint.lintText(
      "import { Logger } from '@nestjs/common';",
      { filePath: 'src/app/project/services/project.service.ts' },
    );
    expect(appResult.messages).toContainEqual(
      expect.objectContaining({
        ruleId: 'nest-boot/logger-no-direct-nestjs-import',
      }),
    );

    const [specResult] = await lint.lintText(
      "import { Logger } from '@nestjs/common';",
      { filePath: 'src/app/project/services/project.service.spec.ts' },
    );
    expect(
      specResult.messages.some(
        ({ ruleId }) => ruleId === 'nest-boot/logger-no-direct-nestjs-import',
      ),
    ).toBe(false);
  });

  it('requires QueueModule in @Module imports when registering queue or processor providers', async () => {
    const [missingResult] = await typedLint.lintText(
      [
        "import { BaseJob, Job, BaseQueue, Processor, Queue } from '@nest-boot/queue';",
        "import { Module } from '@nestjs/common';",
        '@Queue() class SampleQueue extends BaseQueue {}',
        'import { z } from "zod";',
        '@Job(SampleQueue) class SampleJob extends BaseJob { readonly dataSchema = z.object({}); }',
        '@Processor(SampleJob) class SampleProcessor { async process(_job: import("@nest-boot/queue").JobExecution<typeof SampleJob>): Promise<void> {} }',
        '@Module({ providers: [SampleQueue, SampleJob, SampleProcessor] })',
        'export class IssueModule {}',
      ].join('\n'),
      { filePath: 'src/app/issue/issue.module.ts' },
    );
    expect(missingResult.messages).toContainEqual(
      expect.objectContaining({
        ruleId: 'nest-boot/queue-require-module-import',
      }),
    );

    const [validResult] = await typedLint.lintText(
      [
        "import { BaseJob, Job, BaseQueue, Processor, Queue, QueueModule } from '@nest-boot/queue';",
        "import { Module } from '@nestjs/common';",
        '@Queue() class SampleQueue extends BaseQueue {}',
        'import { z } from "zod";',
        '@Job(SampleQueue) class SampleJob extends BaseJob { readonly dataSchema = z.object({}); }',
        '@Processor(SampleJob) class SampleProcessor { async process(_job: import("@nest-boot/queue").JobExecution<typeof SampleJob>): Promise<void> {} }',
        '@Module({ imports: [QueueModule], providers: [SampleQueue, SampleJob, SampleProcessor] })',
        'export class IssueModule {}',
      ].join('\n'),
      { filePath: 'src/app/issue/issue.module.ts' },
    );
    expect(
      validResult.messages.some(
        ({ ruleId }) => ruleId === 'nest-boot/queue-require-module-import',
      ),
    ).toBe(false);
  }, 90_000);
});

describe('service imports', () => {
  it('checks direct imports and symbols behind a re-export', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'example-service-imports-'));
    try {
      const reexports = join(folder, 'reexports.js');
      await writeFile(
        join(folder, 'reexports.ts'),
        [
          "export { ProjectResolver as Finder } from '@/app/project/resolvers/project.resolver.js';",
          "export { Project } from '@/app/project/entities/project.entity.js';",
        ]
          .join('\n')
          .replaceAll('@/app', join(cwd, 'src/app')),
      );
      const [result] = await typedLint.lintText(
        [
          "import { ProjectResolver } from '../resolvers/project.resolver.js';",
          "import type { ProjectRetentionScheduler } from '../schedulers/project-retention.scheduler.js';",
          `import { Finder as Alias } from '${reexports}';`,
          `import * as project from '${reexports}';`,
          `void import('${reexports}');`,
          `import { Project } from '${reexports}';`,
          "import { IssueService } from '@/app/issue/services/issue.service.js';",
        ].join('\n'),
        { filePath: projectFile },
      );
      expect(result.fatalErrorCount).toBe(0);
      const direct = result.messages.filter(
        ({ ruleId }) => ruleId === 'app-structure/dependencies',
      );
      expect(direct.map(({ line }) => line)).toEqual([1, 2]);
      const violations = result.messages.filter(
        ({ ruleId }) => ruleId === 'app-structure/reexported-dependencies',
      );
      expect(violations.map(({ line }) => line)).toEqual([3, 4, 5]);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
