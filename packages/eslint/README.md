# @nest-boot/eslint

Shared ESLint v10 flat configurations and custom convention rules for Nest Boot applications and libraries.

## Installation & Usage

### 1. Use a Full Preset (Recommended)

Applications use `@nest-boot/eslint/app` (aligned with `@nest-boot/tsconfig/app.json`):

```js
import app from "@nest-boot/eslint/app";
import { defineConfig } from "eslint/config";

export default defineConfig([...app]);
```

The application TypeScript configuration maps `@/*` to `src/*`. When running ESLint programmatically via the Node.js API from a monorepo root, point ESLint's `cwd` to the target application directory.
The `app` preset treats first-level directories under `src/app` as business domains and enforces the following conventions (type-aware rules run only on TypeScript files, while JavaScript utility scripts use generic rules):

- Use `@/app/<domain>/.../<file>.js` for cross-domain imports and relative paths within the same domain. The root `src/app/app.module.ts` also imports domain modules via `@/app/...` aliases.
- Barrel `index.ts` files are disallowed under `src/app`. Each implementation file exports at most one primary class or top-level utility function matching its filename (non-module implementation files may still contain unexported file-local helper functions).
- Domain module classes live in `src/app/<domain>/<domain>.module.ts`. Root registration calls belong in `src/app/app.module.ts`.
- `app-structure/module-registration` checks configurable imports from `@nest-boot/*` in `src/app/app.module.ts`. ESLint can add `.forRoot()` to unambiguous inline imports that accept zero arguments. Only `src/app/app.module.ts` may call `forRoot()` or `forRootAsync()`.
- Domain modules can export selected repository providers. Import `DatabaseModule` directly where needed and keep it out of domain exports.
- Implementations live in role-specific directories such as `entities/`, `embeddables/`, `repositories/`, `services/`, `subscribers/`, `resolvers/`, and `dtos/`. Entry decorators—including method-level scheduler decorators—participate in file-location checks, and MikroORM `EventSubscriber` classes live in `subscribers/*.subscriber.ts` (registered as `@Injectable()` providers via `em.getEventManager().registerSubscriber(this)`).
- Mastra application implementations live in `workflows/*.workflow.ts`, `steps/*.step.ts`, `agents/*.agent.ts`, and `tools/*.tool.ts`, with matching class suffixes (for example, `PublishWorkflow` in `workflows/publish.workflow.ts`).
- Runtime circular imports across `src/app` implementation files are disallowed. Type-only imports and type-only re-exports do not count toward runtime cycles.
- Controllers, resolvers, processors, commands, schedulers, and Mastra providers (`workflows/`, `steps/`, `agents/`, `tools/`) access persistence exclusively through Services and must not import or inject Repositories, Subscribers, or `EntityManager` directly. Run static connection queries in Services. Scheduled entry points live in `schedulers/*.scheduler.ts` and inject Services. Services and Mastra providers must not depend back on entry points, and Services must not depend on Subscribers. Subscribers (`subscribers/*.subscriber.ts`) must not depend on Mastra providers or entry points. Data-access classes live in `repositories/*.repository.ts`, extend `EntityRepository` from `@nest-boot/database`, carry `@Repository(Entity)` (aligned with the entity name and without `@Injectable()`), and register directly in `@Module({ providers })`. MikroORM constructs repositories. Leave out constructors and Nest property injection, and avoid the [reserved static provider keys](docs/rules/database-repository-definition.md). Keep `@Queue()` classes in `queues/*.queue.ts`, `@Job()` classes in `jobs/*.job.ts`, and `@Processor()` classes in `processors/*.processor.ts`. Modules providing `@Queue()` classes must import `QueueModule` (`nest-boot/queue-require-module-import`), and application source files import `Logger` from `@nest-boot/logger` rather than `@nestjs/common` (`nest-boot/logger-no-direct-nestjs-import`). Repositories must not depend on Services, Subscribers, Mastra providers, or entry points, and `@InjectRepository`, `getRepositoryToken`, and `em.getRepository()` are disallowed. Use repository methods for queries and entity construction. Inside repositories use `this.em`. Services inject `EntityManager` directly for transactions and managed writes. The [raw SQL](docs/rules/database-no-raw-sql.md) and [direct write](docs/rules/database-prefer-unit-of-work.md) rules also apply inside repositories and subscribers. Entities (`entities/*.entity.ts`, inheriting from `BaseEntity`), embeddables (`embeddables/*.embeddable.ts`), DTOs (`dtos/`), connection definitions (`connections/`), and pure support files (`utils/`, `enums/`, `schemas/`, `interfaces/`, `types/`) must not depend on Repositories, Services, Subscribers, Mastra providers, or entry points, and support files under `utils/`, `enums/`, `schemas/`, `interfaces/`, and `types/` must not import runtime database handles or run connection queries.

Reusable libraries use `@nest-boot/eslint/library` (aligned with `@nest-boot/tsconfig/library.json`):

```js
import library from "@nest-boot/eslint/library";
import { defineConfig } from "eslint/config";

export default defineConfig([...library]);
```

Libraries retain a public `src/index.ts`. Within `src/` or its domain subdirectories, exported type aliases live in `types/*.type.ts`, interfaces in `interfaces/*.interface.ts`, and enums in `enums/*.enum.ts`. GraphQL DTOs live in `dtos/`, or in `inputs/` and `objects/` when grouped by direction. Services, repositories, schedulers, and utilities live in `services/`, `repositories/`, `schedulers/`, and `utils/`, respectively. `*.module.ts` and `*.module-definition.ts` files (and their colocated tests) live directly at the package's `src/` root.
A module definition pairs with a sibling module of the same stem—for example, `src/catalog.module-definition.ts` pairs with `src/catalog.module.ts` (and optional singleton core module `src/catalog-core.module.ts`). The definition file configures `forRoot` via `ConfigurableModuleBuilder` from `@nest-boot/common` and exports only the builder's destructured output (`ConfigurableModuleClass`, tokens, types); standalone constants belong in `*.constants.ts`. When a library module overrides `forRoot` or `forRootAsync`, it must extend the generated base class from its sibling definition file and delegate to `super.forRoot` / `super.forRootAsync`. Module files handle Nest module wiring only; extract standalone helpers into `utils/*.util.ts`.
Each implementation file exports at most one top-level primary class or function (files other than `*.module.ts` and `*.module-definition.ts` may include unexported file-local helper functions). Exported plain functions (including arrow functions assigned to `const`) live in a matching `utils/*.util.ts` file (for example, `formatIssue` in `utils/format-issue.util.ts`). Decorator factories use `PascalCase` names in `decorators/*.decorator.ts` (for example, `ObjectType` in `decorators/object-type.decorator.ts`). `PascalCase` factories returning constructors may use `factories/*.factory.ts`, while Mastra base-class factories keep their role suffixes. Keep function overloads together with their implementation; factories may declare inner GraphQL classes parameterized at runtime.

Service, repository, and entry class names must match their role and filename (for example, `IssueResolver` in `resolvers/issue.resolver.ts`). Repositories in `repositories/*.repository.ts` extend `EntityRepository` and bind their entity via `@Repository(Entity)`; entities in `entities/*.entity.ts` extend `BaseEntity` (or a `BaseEntity` mixin) and must not set `@Entity({ repository })`; embeddables live in `embeddables/*.embeddable.ts`. Role directories allow colocated tests and `index.ts` re-export barrels. Services must not depend on library entry classes, repositories must not depend on library services or entry classes, and entities, embeddables, and DTOs must not depend on library repositories, services, or entry classes (including through re-exports). Package-internal runtime import cycles are disallowed, while type-only imports and type-only re-exports are allowed for bidirectional type references. MikroORM `OneToOne` and `ManyToOne` entity relations must explicitly set `ref: true` and be typed as `Ref<T>`. For these reference types, `eslint --fix` inserts a missing `ref: true` or replaces a literal `ref: false`. Resolve dynamic options and `mapToPk: true` manually.

Both presets check repository imports in entry files, including MikroORM repositories re-exported by another package. Inject a domain service for database operations. A type-only namespace import may reference a model from a module that also exports a repository.

Both applications and libraries place Zod/validation schemas in `schemas/*.schema.ts`, with colocated unit and type tests named `*.schema.spec.ts` and `*.schema.spec-d.ts`.

ESLint counts code lines, excluding blank lines and comment-only lines. The default limit is 500. Only JavaScript and TypeScript files with `.spec`, `.spec-d`, `.test` or `.test-d` immediately before the extension get 1,000 lines. For example, `test/e2e/users.spec.ts` gets 1,000 lines, while `test/fixtures/users.fixture.ts` and `web/e2e/utils/start-server.ts` get 500.

To reuse only the file limits, import `maxLines` from `@nest-boot/eslint/max-lines` and add `...maxLines` after your frontend preset in the flat config array.

Framework-agnostic Node.js/TypeScript packages or shared base setups can use `@nest-boot/eslint/base` directly (enabling generic JavaScript, TypeScript, JSX, JSDoc, import-sorting, Prettier, and `max-lines` rules without `nest-boot/*` domain or directory-layout constraints):

```js
import base from "@nest-boot/eslint/base";
import { defineConfig } from "eslint/config";

export default defineConfig([...base]);
```

`@nest-boot/eslint/app`, `@nest-boot/eslint/library`, and `@nest-boot/eslint/eslint-plugin` all compose `@nest-boot/eslint/base` with `nestBoot.configs.recommended`. Test file conventions are enforced uniformly by `nest-boot/test-layout` (see [`docs/rules/test-layout.md`](docs/rules/test-layout.md)):

- Disallows `*.test.*`, `*.e2e-spec.*`, `*.test-d.*`, and `*.type-test.*` in favor of `*.spec.*` and `*.spec-d.*`.
- Files invoking Vitest suite/test registration APIs at the top level must be named `*.spec.*`; non-spec files calling `expectTypeOf` or `assertType` must be named `*.spec-d.*`.
- Test and type-test files under `test/` must be placed in `test/integration/` or `test/e2e/` (customizable via `testDirectories`; helper and fixture files under `test/` are unrestricted).
- Colocated `*.spec.*` and `*.spec-d.*` files outside `test/` must share their filename stem with an adjacent implementation file (`.ts`, `.tsx`, `.mts`, `.cts`, `.js`, `.jsx`, `.mjs`, `.cjs`, or `.json`), supporting single-segment `kebab-case` topic splits such as `foo.<topic>.spec.*` and `foo.<topic>.spec-d.*`.

ESLint plugin packages use `@nest-boot/eslint/eslint-plugin`.

Both the `app` and `library` presets require dependency-injected constructor parameters to use the `camelCase` name matching their injected class. Common abbreviations and project-specific overrides can be configured via [`nest-boot/dependency-injection-parameter-name`](docs/rules/dependency-injection-parameter-name.md).

### 2. Use as a Standalone ESLint Plugin

If a project maintains its own TypeScript ESLint configuration, import the default plugin from `@nest-boot/eslint` and spread `nestBoot.configs.recommended` (with `@typescript-eslint/parser` and `projectService: true` enabled):

```js
import js from "@eslint/js";
import nestBoot from "@nest-boot/eslint";
import { defineConfig } from "eslint/config";
import tsEslint from "typescript-eslint";

export default defineConfig([
  js.configs.recommended,
  ...tsEslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true },
    },
  },
  ...nestBoot.configs.recommended,
]);
```

### 3. Configure Individual Rules Selectively

The default export of `@nest-boot/eslint` is a standard ESLint v10 plugin object (`{ meta, rules, configs }`) that can be registered under the `"nest-boot"` namespace:

```js
import nestBoot from "@nest-boot/eslint";
import tsParser from "@typescript-eslint/parser";

export default [
  {
    files: ["**/*.ts"],
    languageOptions: {
      parser: tsParser,
      parserOptions: { projectService: true },
    },
    plugins: {
      "nest-boot": nestBoot,
    },
    rules: {
      "nest-boot/database-entity-property-config-from-types": "error",
      "nest-boot/database-entity-property-datetime-precision": "error",
      "nest-boot/database-entity-property-opt": "error",
      "nest-boot/graphql-field-config-from-types": "error",
    },
  },
];
```

## Exports & Configs

| Entry Point                                          | Description                                                                                                                                                                                                                              |
| :--------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@nest-boot/eslint/max-lines`                        | Standalone file limits for projects with their own ESLint preset                                                                                                                                                                         |
| `@nest-boot/eslint/base`                             | Shared base preset (generic JS/TS/JSDoc/import-sort/Prettier and `max-lines` rules without `nest-boot` plugin rules; inherited by `app`, `library`, and `eslint-plugin`)                                                                 |
| `@nest-boot/eslint/app`                              | Full application preset (inherits `@nest-boot/eslint/base` + `nestBoot.configs.recommended` + application directory layout and import-boundary rules)                                                                                    |
| `@nest-boot/eslint/library`                          | Full library preset (inherits `@nest-boot/eslint/base` + `nestBoot.configs.recommended` + library directory layout and declaration rules)                                                                                                |
| `@nest-boot/eslint/eslint-plugin`                    | Full ESLint plugin preset (inherits `@nest-boot/eslint/base` + `nestBoot.configs.recommended` + ESLint rule authoring and metadata checks)                                                                                               |
| `@nest-boot/eslint` (`nestBoot.configs.recommended`) | Standard ESLint plugin recommended preset (registers the `nest-boot` plugin, enables the recommended rules, disables `graphql-require-describe-enum-type` and `graphql-require-description` in TS test files, and checks JS test layout) |

## Rules

For TypeScript source files, `recommended` enables every rule below except `logger-no-direct-nestjs-import`. The `app` preset enables that rule in application source. For TypeScript tests (`**/test/**` or `*.{spec,spec-d,test,test-d}.*`), `recommended` disables `database-no-entity-construction`, `database-no-filters`, `database-no-raw-sql`, `database-prefer-unit-of-work`, `graphql-require-describe-enum-type` and `graphql-require-description`. For JavaScript files, it enables only `test-layout`.

<!-- begin auto-generated rules list -->

🔧 Automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/user-guide/command-line-interface#--fix).\
💭 Requires [type information](https://typescript-eslint.io/linting/typed-linting).

| Name                                                                                                       | Description                                                                                                             | 🔧  | 💭  |
| :--------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- | :-- | :-- |
| [database-entity-property-config-from-types](docs/rules/database-entity-property-config-from-types.md)     | enforce MikroORM entity and embeddable property decorator configuration from TypeScript types                           | 🔧  | 💭  |
| [database-entity-property-datetime-precision](docs/rules/database-entity-property-datetime-precision.md)   | require millisecond or coarser precision for MikroORM datetime columns                                                  | 🔧  |     |
| [database-entity-property-definite-assignment](docs/rules/database-entity-property-definite-assignment.md) | require definite assignment assertions on uninitialized entity properties                                               | 🔧  |     |
| [database-entity-property-no-spread](docs/rules/database-entity-property-no-spread.md)                     | require explicit options in entity field decorators                                                                     |     |     |
| [database-entity-property-opt](docs/rules/database-entity-property-opt.md)                                 | require Opt<T> for initialized non-nullable entity properties and remove redundant nullable wrappers                    | 🔧  | 💭  |
| [database-no-entity-construction](docs/rules/database-no-entity-construction.md)                           | disallow constructing BaseEntity subclasses with new                                                                    |     | 💭  |
| [database-no-filters](docs/rules/database-no-filters.md)                                                   | disallow implicit MikroORM filters                                                                                      |     | 💭  |
| [database-no-raw-sql](docs/rules/database-no-raw-sql.md)                                                   | disallow raw SQL execution on MikroORM entity managers, connections and drivers                                         |     | 💭  |
| [database-no-redundant-module-import](docs/rules/database-no-redundant-module-import.md)                   | disallow the direct DatabaseModule import when a feature registration already provides it                               | 🔧  |     |
| [database-no-repository-lookup](docs/rules/database-no-repository-lookup.md)                               | disallow @InjectRepository, getRepositoryToken, and EntityManager.getRepository() in favor of custom repository classes |     | 💭  |
| [database-no-session-context-mutation](docs/rules/database-no-session-context-mutation.md)                 | disallow changing the session of an existing MikroORM EntityManager                                                     |     | 💭  |
| [database-prefer-repository](docs/rules/database-prefer-repository.md)                                     | require repositories for entity access outside persistence implementations                                              |     | 💭  |
| [database-prefer-unit-of-work](docs/rules/database-prefer-unit-of-work.md)                                 | require Unit of Work writes for MikroORM entity lifecycle events                                                        |     | 💭  |
| [database-repository-definition](docs/rules/database-repository-definition.md)                             | enforce repository naming, entity binding, and MikroORM-managed construction                                            | 🔧  | 💭  |
| [dependency-injection-parameter-name](docs/rules/dependency-injection-parameter-name.md)                   | require injected constructor parameter names to match their classes                                                     |     | 💭  |
| [enum-member-naming](docs/rules/enum-member-naming.md)                                                     | require UPPER_SNAKE_CASE enum members with identical string values                                                      |     |     |
| [graphql-field-config-from-types](docs/rules/graphql-field-config-from-types.md)                           | enforce @Field decorator type and nullable configuration from TypeScript types                                          | 🔧  | 💭  |
| [graphql-field-definite-assignment](docs/rules/graphql-field-definite-assignment.md)                       | require definite assignment assertions on uninitialized GraphQL @Field properties                                       | 🔧  |     |
| [graphql-no-direct-nestjs-import](docs/rules/graphql-no-direct-nestjs-import.md)                           | require importing GraphQL symbols through the Nest Boot public entry point                                              |     |     |
| [graphql-require-describe-enum-type](docs/rules/graphql-require-describe-enum-type.md)                     | require describeEnumType beside static GraphQL enums and register the enum directly                                     |     |     |
| [graphql-require-description](docs/rules/graphql-require-description.md)                                   | require non-empty GraphQL descriptions on types, fields, operations, arguments, enums, unions, and scalars              |     |     |
| [logger-no-direct-nestjs-import](docs/rules/logger-no-direct-nestjs-import.md)                             | require importing Logger from @nest-boot/logger instead of @nestjs/common                                               |     |     |
| [queue-processor-name](docs/rules/queue-processor-name.md)                                                 | require a processor class name to match its declared job class                                                          |     | 💭  |
| [queue-require-module-import](docs/rules/queue-require-module-import.md)                                   | require importing QueueModule in @Module definitions that register @Queue() providers                                   |     | 💭  |
| [test-layout](docs/rules/test-layout.md)                                                                   | enforce test and type-test file naming, test/ directory placement, and adjacent implementation stems                    |     |     |

<!-- end auto-generated rules list -->

## Migration Notes

`@nest-boot/eslint` consolidates the former `@nest-boot/eslint-config` and `@nest-boot/eslint-plugin` packages. Replace both dependencies with `@nest-boot/eslint` (importing `@nest-boot/eslint/app` for applications, `@nest-boot/eslint/library` for libraries, or `@nest-boot/eslint` with `nestBoot.configs.recommended` for standalone plugin rules) and update rule IDs to `nest-boot/<domain>-<rule>`:

| Legacy Rule ID                                   | New Rule ID                                              |
| :----------------------------------------------- | :------------------------------------------------------- |
| `@nest-boot/entity-property-config-from-types`   | `nest-boot/database-entity-property-config-from-types`   |
| `@nest-boot/entity-property-definite-assignment` | `nest-boot/database-entity-property-definite-assignment` |
| `@nest-boot/entity-property-no-spread`           | `nest-boot/database-entity-property-no-spread`           |
| `@nest-boot/graphql-field-config-from-types`     | `nest-boot/graphql-field-config-from-types`              |
| `@nest-boot/graphql-field-definite-assignment`   | `nest-boot/graphql-field-definite-assignment`            |
| `@nest-boot/queue/processor-name`                | `nest-boot/queue-processor-name`                         |

The recommended preset also enables `nest-boot/database-entity-property-opt`. Add it to custom configurations to keep checking `Opt<T>` separately from column mappings.

## Testing rules

Use RuleTester for individual diagnostics and exact fixes. Use fast-check with Vitest for combinations of inputs, such as verifying that repeated fixes leave an entity unchanged. Run Stryker against one rule and its tests from the workspace root.

```bash
pnpm --filter @nest-boot/eslint test:mutation --mutate 'src/rules/database-entity-property-opt.ts' --testFiles 'src/rules/database-entity-property-opt.spec.ts'
```
