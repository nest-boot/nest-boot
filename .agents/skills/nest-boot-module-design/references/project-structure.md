# Application & Library Directory Layout

## Application Layout (`@nest-boot/eslint/app`)

First-level directories under `src/app/` represent bounded domains (`src/app/<domain>/`), alongside the root `src/app/app.module.ts`, root dynamic module registrations in `src/app/modules/*.module.ts`, and shared application helpers in `src/app/common/`.

```text
src/
├── main.ts
├── cli.ts                              # await CommandFactory.run(AppModule)
├── database/
│   ├── migrations/                     # Generated & handwritten MikroORM migrations (no specs here)
│   └── seeders/
└── app/
    ├── app.module.ts                   # Composition root (@Module)
    ├── modules/                        # DynamicModule constants only (no @Module() classes)
    │   ├── auth.module.ts              # export const AuthDynamicModule = AuthModule.forRootAsync(...)
    │   └── database.module.ts          # export const DatabaseDynamicModule = DatabaseModule.forRootAsync(...)
    ├── common/                         # Shared pipes, utils, mixins, interfaces (import exact file via @/app/common/...)
    │   ├── pipes/
    │   └── utils/
    └── issue/                          # Example domain module
        ├── issue.module.ts             # IssueModule
        ├── entities/
        │   └── issue.entity.ts         # class Issue extends BaseEntity
        ├── repositories/
        │   └── issue.repository.ts     # @Repository(Issue) class IssueRepository extends EntityRepository<Issue>
        ├── services/
        │   ├── issue.service.ts        # class IssueService
        │   └── issue.service.spec.ts   # Colocated unit test
        ├── subscribers/
        │   └── issue-audit.subscriber.ts # @Injectable() class IssueAuditSubscriber implements EventSubscriber
        ├── resolvers/
        │   └── issue.resolver.ts       # class IssueResolver
        ├── controllers/
        │   └── issue.controller.ts     # class IssueController
        ├── commands/
        │   └── sync-issue.command.ts   # class SyncIssueCommand extends BaseCommand
        ├── queues/
        │   └── issue.queue.ts          # @Queue() class IssueQueue extends BaseQueue
        ├── processors/
        │   └── issue.processor.ts      # @Processor(IssueQueue) class IssueProcessor extends BaseProcessor
        ├── schedulers/
        │   └── issue-retention.scheduler.ts # class IssueRetentionScheduler (@Cron / @Interval / @Schedule)
        ├── agents/
        │   └── workspace.agent.ts      # class WorkspaceAgent extends BaseAgent({ ... })
        ├── tools/
        │   └── create-issue.tool.ts    # class CreateIssueTool extends BaseTool(...)
        ├── workflows/
        │   └── triage.workflow.ts      # class TriageWorkflow extends BaseWorkflow(...)
        ├── steps/
        │   └── classify.step.ts        # class ClassifyStep extends BaseStep(...)
        ├── connections/
        │   └── issue.connection-definition.ts
        ├── dtos/
        │   ├── create-issue.input.ts   # *Input (*.input.ts; *.inputs.ts is blocked)
        │   ├── issue.connection.ts     # *Connection
        │   ├── issue-connection.args.ts# *ConnectionArgs / *Args
        │   ├── issue-count.args.ts     # *Args
        │   └── issue-summary.object.ts # *Object / *Dto
        ├── enums/
        │   └── issue-priority.enum.ts  # All enum declarations in src/app/** MUST live in enums/*.enum.ts
        ├── schemas/
        │   └── issue-filter.schema.ts  # Reusable Zod schemas
        └── utils/
            └── normalize-query.util.ts # Pure camelCase helper matching filename stem
```

### Root & Domain Module Wiring Rules (`app-structure/module-registration`)

ESLint can add `.forRoot()` to an unambiguous inline root import when the method accepts no arguments. Feature module files under `src/app/` cannot call `forRoot()` or `forRootAsync()` on any module. Define root registrations in `app.module.ts` or `src/app/modules/`.

`@nest-boot/eslint/app` checks root imports from `@nest-boot/*` with `app-structure/module-registration`:

- In `src/app/app.module.ts`, ALWAYS register configurable `@nest-boot/*` modules with `.forRoot()` / `.forRootAsync()` or via `src/app/modules/*.module.ts` dynamic module constants. Non-configurable modules (`UserFileModule`, `WorkspaceFileModule`, `RequestContextModule`, `MiddlewareModule`, `CommandModule`) have no `.forRoot()`.
- In `src/app/<domain>/<domain>.module.ts`, ALWAYS import static module classes or call `.forFeature(...)`—NEVER call `.forRoot()` / `.forRootAsync()` or import `src/app/modules/*`.

```ts
// src/app/app.module.ts
import { ConfigModule } from "@nest-boot/config";
import { GraphQLModule } from "@nest-boot/graphql";
import { LoggerModule } from "@nest-boot/logger";
import { ValidatorModule } from "@nest-boot/validator";
import { Module } from "@nestjs/common";

import { IssueModule } from "@/app/issue/issue.module.js";
import { AuthDynamicModule } from "@/app/modules/auth.module.js";
import { DatabaseDynamicModule } from "@/app/modules/database.module.js";

@Module({
  imports: [
    ConfigModule.forRoot(),
    LoggerModule.forRoot(),
    DatabaseDynamicModule,
    AuthDynamicModule,
    GraphQLModule.forRoot(),
    ValidatorModule.forRoot(),
    IssueModule,
  ],
})
export class AppModule {}
```

```ts
// src/app/issue/issue.module.ts
import { AuthModule } from "@nest-boot/auth";
import { DatabaseModule } from "@nest-boot/database";
import { GraphQLConnectionModule } from "@nest-boot/graphql-connection";
import { LoggerModule } from "@nest-boot/logger";
import { Module } from "@nestjs/common";

import { IssueStatusModule } from "@/app/issue-status/issue-status.module.js";

import { IssueRepository } from "./repositories/issue.repository.js";
import { IssueResolver } from "./resolvers/issue.resolver.js";
import { IssueService } from "./services/issue.service.js";
import { CreateIssueTool } from "./tools/create-issue.tool.js";

@Module({
  imports: [
    // Do NOT also list DatabaseModule when DatabaseModule.forFeature(...) is imported
    DatabaseModule.forFeature({ repositories: [IssueRepository] }),
    AuthModule,
    GraphQLConnectionModule,
    LoggerModule,
    IssueStatusModule,
  ],
  // Never put IssueRepository in providers; DatabaseModule.forFeature registers it
  providers: [IssueService, IssueResolver, CreateIssueTool],
  // Another module imports IssueModule to inject the service or tool.
  exports: [IssueService, CreateIssueTool],
})
export class IssueModule {}
```

## Library Package Layout (`@nest-boot/eslint/library`)

Publishable `@nest-boot/*` or internal library packages use `@nest-boot/eslint/library`:

- `src/index.ts` is the public barrel export.
- `src/<name>.module.ts` and optional `src/<name>.module-definition.ts` live directly in `src/` (not nested folders).
- `src/<name>.module-definition.ts` exports the result of `ConfigurableModuleBuilder` from `@nest-boot/common` with `.setClassMethodName("forRoot")`. Keep independent tokens and constants in `src/<name>.constants.ts`.
- To support `forRoot()` without arguments, pass typed defaults to the Nest Boot builder, for example `.build({})` when an empty object satisfies the options type. Plain `.build()` requires an argument for synchronous registration. Static imports use defaults supplied by the module’s own providers.
- Role folders under `src/`:
  - `types/<kebab>.type.ts` (exported `type` aliases)
  - `interfaces/<kebab>.interface.ts` (exported `interface` declarations)
  - `enums/<kebab>.enum.ts` (all `enum` declarations)
  - `utils/<kebab>.util.ts` (exported camelCase functions)
  - `decorators/<kebab>.decorator.ts` (exported PascalCase decorator factories)
  - `factories/<kebab>.factory.ts` (exported PascalCase class/type factories)
  - `entities/*.{entity,entity-schema}.ts`, `repositories/*.repository.ts`, `services/*.service.ts`, `dtos/`, `connections/*.connection-definition.ts`, `schemas/*.schema.ts`.
