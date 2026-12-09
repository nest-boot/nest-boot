import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';

import exampleConfig from '../../eslint.config.mjs';

const cwd = fileURLToPath(new URL('../../', import.meta.url));
// Exercise the production rule and TypeScript parser on virtual file paths.
const config = await new ESLint({ cwd }).calculateConfigForFile(
  'src/app/app.module.ts',
);
const lint = new ESLint({
  cwd,
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ['**/*.ts'],
      languageOptions: { parser: config.languageOptions.parser },
    },
    ...exampleConfig.filter(
      ({ rules }) =>
        rules?.['app-structure/module-definition'] !== undefined ||
        rules?.['app-structure/class-definition'] !== undefined ||
        rules?.['check-file/filename-naming-convention'] !== undefined,
    ),
  ],
});

const declaration = (name: string) =>
  `import { Module as NestModule } from '@nestjs/common';
    @NestModule({}) export class ${name} {}`;

describe('Nest module definitions', () => {
  it.each([
    ['app/app.module.ts', declaration('AppModule')],
    ['app/issue/issue.module.ts', declaration('IssueModule')],
    [
      'app/workflow-state/workflow-state.module.ts',
      declaration('WorkflowStateModule'),
    ],
    [
      'app/modules/auth.module.ts',
      "import { AuthModule } from '@nest-boot/auth'; export const AuthDynamicModule = AuthModule.forRoot({});",
    ],
  ])('allows %s', async (file, code) => {
    const [result] = await lint.lintText(code, { filePath: `src/${file}` });
    expect(result.messages).toEqual([]);
  });

  it.each([
    [
      'app/modules/auth.module.ts',
      declaration('AuthModule'),
      'app-structure/module-definition/location',
    ],
    [
      'app/modules/nested/auth.module.ts',
      declaration('AuthModule'),
      'check-file/folder-match-with-fex/noMatch',
    ],
    [
      'app/issue/project.module.ts',
      declaration('ProjectModule'),
      'check-file/filename-naming-convention/noMatch',
    ],
    [
      'app/issue/modules/issue.module.ts',
      declaration('IssueModule'),
      'check-file/folder-match-with-fex/noMatch',
    ],
    [
      'app/issue/issue.extra.module.ts',
      declaration('IssueModule'),
      'check-file/filename-blocklist/noMatch',
    ],
    [
      'app/issue.module.ts',
      declaration('IssueModule'),
      'check-file/folder-match-with-fex/noMatch',
    ],
    [
      'issue/issue.module.ts',
      declaration('IssueModule'),
      'check-file/folder-match-with-fex/noMatch',
    ],
    [
      'app/issue/index.ts',
      "import * as nest from '@nestjs/common'; @nest.Module({}) export class IssueModule {}",
      'app-structure/module-definition/location',
    ],
    [
      'app/issue/issue.module.ts',
      declaration('ProjectModule'),
      'app-structure/module-definition/name',
    ],
    [
      'app/app.module.ts',
      declaration('RootModule'),
      'app-structure/module-definition/name',
    ],
    [
      'app/issue/issue.module.ts',
      'export class IssueModule {}',
      'app-structure/module-definition/missing',
    ],
  ])('rejects %s with %s', async (file, code, expected) => {
    const [result] = await lint.lintText(code, { filePath: `src/${file}` });
    expect(
      result.messages.flatMap(({ ruleId, messageId }) =>
        ruleId && messageId ? [`${ruleId}/${messageId}`] : [],
      ),
    ).toContain(expected);
  });
});

describe('GraphQL input definitions', () => {
  const input =
    "import { InputType as Input } from '@nest-boot/graphql'; @Input() export class CreateIssueInput {}";
  it.each([
    ['dtos/create-issue.input.ts', []],
    ['inputs/create-issue.input.ts', ['check-file/folder-match-with-fex']],
    ['dtos/issue-create.input.ts', ['app-structure/class-definition']],
    [
      'dtos/issue.inputs.ts',
      [
        'check-file/filename-blocklist',
        'check-file/filename-naming-convention',
        'app-structure/class-definition',
      ],
    ],
  ] as const)('checks %s against the input class', async (path, expected) => {
    const [result] = await lint.lintText(input, {
      filePath: `src/app/issue/${path}`,
    });
    expect(result.messages.map(({ ruleId }) => ruleId).sort()).toEqual(
      [...expected].sort(),
    );
  });
  it('rejects another input declared in the same file', async () => {
    const [result] = await lint.lintText(
      input + '\n@Input() export class UpdateIssueInput {}',
      {
        filePath: 'src/app/issue/dtos/create-issue.input.ts',
      },
    );
    expect(result.messages.map(({ ruleId }) => ruleId)).toEqual(
      expect.arrayContaining([
        'max-classes-per-file',
        'app-structure/class-definition',
      ]),
    );
  });
});

describe('application class definitions', () => {
  const entity =
    "import { Entity as Stored } from '@mikro-orm/decorators/legacy';";
  const db = "import { Repository } from '@nest-boot/database';";
  const gql = "import * as gql from '@nest-boot/graphql';";
  const resolver =
    gql + '@gql.Resolver() export class ProjectIssuesResolver {}';
  const repository = db + '@Repository(Issue) export class IssueRepository {}';
  const service = 'export class IssueService {}';
  const subscriber =
    "import type { EventSubscriber } from '@mikro-orm/core'; export class IssueAuditSubscriber implements EventSubscriber {}";
  const object = gql + '@gql.ObjectType() export class IssueSummary {}';
  const storedIssue =
    entity + gql + '@Stored() @gql.ObjectType() export class Issue {}';

  it.each([
    ['repositories/issue.repository.ts', repository],
    ['services/issue.service.ts', service],
    ['subscribers/issue-audit.subscriber.ts', subscriber],
    ['entities/issue.entity.ts', storedIssue],
    [
      'entities/issue.entity.ts',
      gql + '@gql.ObjectType() export class Issue {}',
    ],
    ['resolvers/project-issues.resolver.ts', resolver],
    ['dtos/issue-summary.object.ts', object],
    [
      'dtos/issue.connection.ts',
      gql +
        '@gql.ObjectType() export class IssueConnection extends Connection {}',
    ],
    [
      'dtos/issue-count.args.ts',
      gql + '@gql.ArgsType() export class IssueCountArgs {}',
    ],
  ])('allows %s', async (path, code) => {
    const [result] = await lint.lintText(code, {
      filePath: `src/app/issue/${path}`,
    });
    expect(result.messages).toEqual([]);
  });

  it.each([
    ['dtos/workflow-state-connection.args.ts', true],
    ['dtos/workflow-state.args.ts', false],
    ['dtos/workflow-state.connection.args.ts', false],
    ['connections/workflow-state-connection.args.ts', false],
  ])('checks the WorkflowStateConnectionArgs path %s', async (path, valid) => {
    const [result] = await lint.lintText(
      gql +
        '@gql.ArgsType() export class WorkflowStateConnectionArgs extends definition.ConnectionArgs {}',
      { filePath: `src/app/workflow-state/${path}` },
    );
    if (valid) {
      expect(result.messages).toEqual([]);
    } else {
      expect(result.errorCount).toBeGreaterThan(0);
    }
  });

  it.each([
    [
      'dtos/workflow-state.args.ts',
      gql +
        '@gql.ArgsType() export class WorkflowStateArgs extends definition.ConnectionArgs {}',
      'ending in ConnectionArgs',
    ],
    [
      'repositories/other.repository.ts',
      repository,
      'repositories/issue.repository.ts',
    ],
    [
      'repositories/issue.repository.ts',
      'export class Unrelated {}',
      'IssueRepository',
    ],
    ['services/other.service.ts', service, 'services/issue.service.ts'],
    ['services/issue.service.ts', 'export class Unrelated {}', 'IssueService'],
    [
      'subscribers/other.subscriber.ts',
      subscriber,
      'subscribers/issue-audit.subscriber.ts',
    ],
    [
      'subscribers/issue-audit.subscriber.ts',
      'export class Unrelated {}',
      'IssueAuditSubscriber',
    ],
    [
      'services/issue-audit.service.ts',
      subscriber,
      'subscribers/issue-audit.subscriber.ts',
    ],
    ['entities/other.entity.ts', storedIssue, 'entities/issue.entity.ts'],
    ['misc.ts', object, 'dtos/issue-summary.object.ts'],
    ['dtos/summary.object.ts', object, 'dtos/issue-summary.object.ts'],
    [
      'entities/issue.entity.ts',
      storedIssue + '@gql.ObjectType() export class IssueSummary {}',
      'dtos/issue-summary.object.ts',
    ],
    [
      'connections/issue.connection-definition.ts',
      object,
      'dtos/issue-summary.object.ts',
    ],
    [
      'resolvers/issue.resolver.ts',
      resolver + '@gql.Resolver() export class IssueResolver {}',
      'resolvers/project-issues.resolver.ts',
    ],
  ])(
    'reports the expected class or path for %s',
    async (path, code, expected) => {
      const [result] = await lint.lintText(code, {
        filePath: `src/app/issue/${path}`,
      });
      expect(result.messages).toContainEqual(
        expect.objectContaining({
          ruleId: 'app-structure/class-definition',
          message: expect.stringContaining(expected),
        }),
      );
    },
  );
});

describe('entry decorators', () => {
  it.each([
    [
      'controllers/issue.controller.ts',
      "import { Controller as Route } from '@nestjs/common'; @Route() export class IssueController {}",
    ],
    [
      'processors/issue.processor.ts',
      "import * as queue from '@nest-boot/queue'; @queue.Processor(IssueQueue) export class IssueProcessor {}",
    ],
    [
      'commands/issue.command.ts',
      "import { Command } from '@nest-boot/command'; @Command({}) export class IssueCommand {}",
    ],
    [
      'schedulers/issue.scheduler.ts',
      "import { Schedule as Job } from '@nest-boot/schedule'; export class IssueScheduler { @Job({}) run() {} }",
    ],
    [
      'schedulers/issue.scheduler.ts',
      "import * as schedule from '@nestjs/schedule'; export class IssueScheduler { @schedule.Timeout(500) run() {} }",
    ],
  ])('requires %s when its decorator is used', async (path, code) => {
    const [allowed] = await lint.lintText(code, {
      filePath: `src/app/issue/${path}`,
    });
    expect(allowed.messages).toEqual([]);

    const [wrongFilename] = await lint.lintText(code, {
      filePath: 'src/app/issue/issue.ts',
    });
    expect(wrongFilename.messages).toContainEqual(
      expect.objectContaining({
        ruleId: 'app-structure/class-definition',
        message: expect.stringContaining(path),
      }),
    );
  });
});

describe('one implementation per file', () => {
  it.each([
    [
      'utils/format-key.util.ts',
      'export function formatKey() { return [1].map(value => String(value)); }',
    ],
    [
      'utils/format-key.util.ts',
      'export const formatKey = (() => 1) satisfies () => number;',
    ],
    ['utils/format-key.util.ts', 'export const formatKey = function () {};'],
    [
      'utils/format-key.util.ts',
      'export function formatKey(x: string): string; export function formatKey(x: string) { return x; }',
    ],
    [
      'controllers/issue.controller.ts',
      'export class IssueController { formatKey() {} }',
    ],
    ['dtos/issue.dto.ts', 'export class IssueDto {}'],
    ['policy.ts', 'export class Policy {}'],
    [
      'utils/format-key.util.ts',
      'const other = () => 1; export function formatKey() { return other(); }',
    ],
    [
      'services/issue.service.ts',
      'function helper() {} export class IssueService {}',
    ],
    [
      'services/issue.service.ts',
      'export class IssueService {} function helper() {}',
    ],
  ])('accepts %s: %s', async (path, code) => {
    const [result] = await lint.lintText(code, {
      filePath: `src/app/issue/${path}`,
    });
    expect(result.messages).toEqual([]);
  });

  it.each([
    [
      'utils/format-key.util.ts',
      'export function formatKey() {} export const other = () => 1;',
      'single',
    ],
    [
      'utils/format-key.util.ts',
      'export const formatKey = () => 1, other = function () {};',
      'single',
    ],
    ['utils/format-key.util.ts', 'export default () => 1;', 'utilName'],
    ['utils/wrong.util.ts', 'export function formatKey() {}', 'utilFile'],
    ['utils/format-key.util.ts', 'export const formatKey = 1;', 'utilMissing'],
    ['utils/format-key.util.ts', 'function formatKey() {}', 'utilMissing'],
    [
      'services/issue.service.ts',
      'export function helper() {} export class IssueService {}',
      'single',
    ],
    [
      'services/issue.service.ts',
      'export class IssueService {} export function helper() {}',
      'single',
    ],
    [
      'services/issue.service.ts',
      'export class IssueService {} class Helper {}',
      'max-classes-per-file',
    ],
    [
      'policy.ts',
      'export class Policy {} const Other = class {};',
      'max-classes-per-file',
    ],
    ['policy.ts', 'export class Other {}', 'classFile'],
    ['policy.ts', 'export const Policy = class Other {};', 'classFile'],
    [
      'controllers/issue.controller.ts',
      'export class OtherController {}',
      'classFile',
    ],
  ])('rejects %s: %s', async (path, code, violation) => {
    const [result] = await lint.lintText(code, {
      filePath: `src/app/issue/${path}`,
    });
    expect(
      result.messages.map(({ ruleId, messageId }) =>
        ruleId === 'app-structure/class-definition' ? messageId : ruleId,
      ),
    ).toContain(violation);
  });
});
