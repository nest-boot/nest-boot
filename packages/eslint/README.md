# @nest-boot/eslint

Nest Boot 共享 ESLint v9 flat config 预设与自定义代码规范插件。

## 安装与使用

### 1. 使用完整预设（推荐）

业务应用使用 `@nest-boot/eslint/app`（与 `@nest-boot/tsconfig/app.json` 对齐）：

```js
import app from "@nest-boot/eslint/app";
import { defineConfig } from "eslint/config";

export default defineConfig([...app]);
```

应用的 TypeScript 配置将 `@/*` 映射到 `src/*`。通过 ESLint Node API 从仓库根目录运行时，将 ESLint 的 `cwd` 指向目标应用。
app 预设把 `src/app` 下的一级目录视为业务域，并检查以下约定。类型感知规则仅应用于 TypeScript 文件，JavaScript 工具脚本使用通用规则。

- 跨域导入使用 `@/app/<domain>/.../<file>.js`，同域导入使用相对路径。根 `src/app/app.module.ts` 也使用别名导入各业务域。
- `src/app` 下禁止 `index.ts`。每个实现文件至多导出一个与文件名对应的主类或顶层工具函数（非模块文件内可包含未导出的私有顶层辅助函数）。
- 模块类放在 `src/app/<domain>/<domain>.module.ts`，根模块放在 `src/app/app.module.ts`，动态模块注册放在 `src/app/modules/`。
- 业务模块的 `@Module.exports` 只公开业务能力。需要数据库的模块自行导入 `DatabaseModule` 或注册 feature；业务模块禁止重新导出 `DatabaseModule`，也禁止导出 `*Repository`。
- 实现按角色放进对应目录，例如 `entities/`、`repositories/`、`services/`、`resolvers/` 和 `dtos/`。入口装饰器也参与文件位置检查，包括方法上的调度装饰器。
- Mastra 的应用实现分别放在 `workflows/*.workflow.ts`、`steps/*.step.ts`、`agents/*.agent.ts` 和 `tools/*.tool.ts`。类名使用对应后缀，例如 `PublishWorkflow` 放在 `workflows/publish.workflow.ts`。
- `src/app` 的实现文件禁止运行时循环导入。纯类型导入和重导出不计入循环。
- Controller、resolver、processor、command 和 scheduler 通过 Service 访问数据库，禁止直接导入或注入 Repository。调度入口放在 `schedulers/*.scheduler.ts`，由 Scheduler 注入 Service。Service 禁止反向依赖这些入口。数据访问层放在 `repositories/*.repository.ts`，须继承 `@nest-boot/database` 的 `EntityRepository` 并标注 `@Repository(Entity)`（命名与实体对齐，禁止 `@Injectable()`），通过 `DatabaseModule.forFeature({ repositories })` 注册（禁止直接放进 `@Module({ providers })`）；禁止依赖 Service 或入口，并禁止使用 `@InjectRepository`、`getRepositoryToken` 或 `em.getRepository()`。对于已定义自定义仓储类的实体，业务代码禁止直接通过 `EntityManager` 调用仓储已提供的方法（如 `find*`、`count*`、`create`、`assign`、`getReference`、`populate`、`canPopulate`、`map`、`merge`、`insert*`、`upsert*`、`nativeUpdate`、`nativeDelete`、`createQueryBuilder`、`qb`），应注入对应仓储或调用所属域 Service（仅属于工作单元的 `persist`、`remove`、`flush`、`transactional` 等仍通过 `EntityManager` 调用）。实体类放在 `entities/*.entity.ts` 且须继承 `BaseEntity`，禁止反向依赖 Repository、Service 或入口。

可复用库使用 `@nest-boot/eslint/library`（与 `@nest-boot/tsconfig/library.json` 对齐）：

```js
import library from "@nest-boot/eslint/library";
import { defineConfig } from "eslint/config";

export default defineConfig([...library]);
```

库保留公开的 `index.ts`。在 `src` 或其业务子域中，导出的类型别名放到
`types/*.type.ts`，接口放到 `interfaces/*.interface.ts`，枚举放到
`enums/*.enum.ts`。GraphQL DTO 放到 `dtos/`，按输入和输出分组的库也可以使用
`inputs/` 和 `objects/`。服务、仓储、调度器和工具分别放到 `services/`、`repositories/`、`schedulers/` 和
`utils/`。`*.module.ts` 和 `*.module-definition.ts` 及其同置测试放在包的 `src/` 根目录。
配置定义与同名模块配对，例如 `src/catalog.module-definition.ts` 对应
`src/catalog.module.ts`（及单例核心模块 `src/catalog-core.module.ts`）。定义文件通过 `@nest-boot/common` 的 `ConfigurableModuleBuilder` 配置 `forRoot` 并导出 `ConfigurableModuleClass`。该文件只导出 builder 的构建结果；独立定义的常量存放在同名 `*.constants.ts`。库模块重写 `forRoot` 或 `forRootAsync` 时须继承同名定义文件导出的基类，并调用对应的 `super` 方法。模块文件负责 Nest 模块组装，独立辅助函数提取为 `utils/*.util.ts`。
每个实现文件至多导出一个顶层主类或主函数（`*.module.ts` 与 `*.module-definition.ts` 之外的实现文件可包含未导出的私有顶层辅助函数）。导出的普通函数（包括赋值给变量的箭头函数）放在与函数同名的 `utils/*.util.ts`，例如 `formatIssue` 放在 `utils/format-issue.util.ts`。装饰器工厂使用 PascalCase 名称和 `decorators/*.decorator.ts`，例如 `ObjectType` 放在 `decorators/object-type.decorator.ts`。返回构造器的 PascalCase 工厂可使用同名 `*.factory.ts`，Mastra 的基类工厂保留对应的角色后缀。函数重载与实现放在一起，工厂内部可以声明依赖运行时参数的 GraphQL 类型。

服务、仓储和入口类的名称须与角色及文件名对应，例如 `IssueResolver` 放在 `resolvers/issue.resolver.ts`。`repositories/*.repository.ts` 中的仓储须继承 `EntityRepository` 并使用 `@Repository(Entity)` 绑定对应实体；`entities/*.entity.ts` 中的实体类须继承 `BaseEntity`（或其 Mixin），禁止使用 `@Entity({ repository })`。角色目录允许同置测试和用于公开导出的 `index.ts`。服务禁止反向依赖本库的入口类，仓储禁止依赖本库的服务或入口类，实体与 DTO 禁止依赖本库的仓储、服务或入口类，检查也会追踪重导出。实现文件检查包内运行时导入循环，纯类型导入和重导出可用于双向类型引用。MikroORM 实体的一对一和多对一关联须显式配置 `ref: true`，并用 `Ref<T>` 标注。

应用和库都要求 schema 文件放在 `schemas/` 中，文件名为 `*.schema.ts`。同目录的单元测试和类型测试分别命名为 `*.schema.spec.ts` 和 `*.schema.spec-d.ts`。

与框架无关的通用 Node/TypeScript 包或共享基础配置可直接使用 `@nest-boot/eslint/base`（仅启用通用 JavaScript、TypeScript、JSX、JSDoc、导入排序、Prettier 与 `max-lines` 规则——源码文件上限 `500` 行，测试与 fixture 文件上限 `1000` 行，均忽略空行与注释；不包含 `nest-boot/*` 领域与文件结构约束）：

```js
import base from "@nest-boot/eslint/base";
import { defineConfig } from "eslint/config";

export default defineConfig([...base]);
```

`@nest-boot/eslint/app`、`@nest-boot/eslint/library` 与 `@nest-boot/eslint/eslint-plugin` 均同时组合 `@nest-boot/eslint/base` 与 `nestBoot.configs.recommended`。通过 `nest-boot/test-layout` 规则统一校验测试文件布局约定（详见 [测试文件布局规则](docs/rules/test-layout.md)）：

- 禁止使用 `*.test.*`、`*.e2e-spec.*`、`*.test-d.*` 和 `*.type-test.*`，统一使用 `*.spec.*` 与 `*.spec-d.*`。
- 顶层调用 Vitest 测试接口的文件须命名为 `*.spec.*`，调用 `expectTypeOf` / `assertType` 的非测试文件须命名为 `*.spec-d.*`。
- `test/` 目录下的测试和类型测试必须放在 `test/integration/` 或 `test/e2e/` 中（可通过 `testDirectories` 选项自定义，`test/` 下的其他辅助与 fixture 文件不受限制）。
- `test/` 之外的就近 `*.spec.*` 与 `*.spec-d.*` 文件必须与同目录下的实现文件（`.ts`、`.tsx`、`.mts`、`.cts`、`.js`、`.jsx`、`.mjs`、`.cjs` 或 `.json`）共享文件名 stem（支持拆分写成 `foo.spec.*` / `foo.<topic>.spec.*` 与 `foo.spec-d.*` / `foo.<topic>.spec-d.*`，其中 `<topic>` 为单段 `kebab-case`）。

ESLint 插件包使用 `@nest-boot/eslint/eslint-plugin`。

应用和库预设都要求依赖注入的构造器参数使用类名对应的小驼峰名称。常见缩写和项目别名可通过 [依赖注入参数命名规则](docs/rules/dependency-injection-parameter-name.md) 配置。

### 2. 仅作为 ESLint 插件接入已有配置

如果项目已有自有 TypeScript ESLint 配置，可通过主入口导入标准 ESLint 插件并叠加 `nestBoot.configs.recommended`（需启用 `@typescript-eslint/parser` 与类型服务 `projectService: true`）：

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

### 3. 单独按需配置规则

`@nest-boot/eslint` 主入口默认导出符合 ESLint v9 标准的单插件对象 `{ meta, rules, configs }`，可直接挂载在 `"nest-boot"` 命名空间下：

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
      "nest-boot/graphql-field-config-from-types": "error",
    },
  },
];
```

## Exports & Configs

| 入口                                                 | 说明                                                                                                                                              |
| :--------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@nest-boot/eslint/base`                             | 共享基础预设（通用 JS/TS/JSDoc/import-sort/Prettier 与 `max-lines` 规则，不含 `nest-boot` 插件规则，被 `app`、`library` 和 `eslint-plugin` 继承） |
| `@nest-boot/eslint/app`                              | 业务应用完整预设（继承 `@nest-boot/eslint/base` + `nestBoot.configs.recommended` + 应用目录结构和导入边界规则）                                   |
| `@nest-boot/eslint/library`                          | 可复用库完整预设（继承 `@nest-boot/eslint/base` + `nestBoot.configs.recommended` + 库目录结构和声明约束规则）                                     |
| `@nest-boot/eslint/eslint-plugin`                    | ESLint 插件完整预设（继承 `@nest-boot/eslint/base` + `nestBoot.configs.recommended` + 规则编写与元数据检查）                                      |
| `@nest-boot/eslint` (`nestBoot.configs.recommended`) | 标准 ESLint 插件推荐预设（仅注册 `nest-boot` 插件并启用全部领域规则及 JS 测试布局检查，不覆盖外部规则与 `parserOptions`）                         |

## Rules

<!-- begin auto-generated rules list -->

💼 Configurations enabled in.\
🚫 Configurations disabled in.\
✅ Set in the `recommended` configuration.\
🔧 Automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/user-guide/command-line-interface#--fix).\
💭 Requires [type information](https://typescript-eslint.io/linting/typed-linting).

| Name                                                                                                       | Description                                                                                                                                        | 💼  | 🚫  | 🔧  | 💭  |
| :--------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------- | :-- | :-- | :-- | :-- |
| [database-entity-property-config-from-types](docs/rules/database-entity-property-config-from-types.md)     | enforce @Property and @Enum decorator configuration from TypeScript types and require Opt<T> on initialized properties                             | ✅  |     | 🔧  | 💭  |
| [database-entity-property-definite-assignment](docs/rules/database-entity-property-definite-assignment.md) | require definite assignment assertions on uninitialized entity properties                                                                          | ✅  |     | 🔧  |     |
| [database-entity-property-no-spread](docs/rules/database-entity-property-no-spread.md)                     | require explicit options in entity field decorators                                                                                                | ✅  |     |     |     |
| [database-no-redundant-module-import](docs/rules/database-no-redundant-module-import.md)                   | disallow the direct DatabaseModule import when a feature registration already provides it                                                          | ✅  |     | 🔧  |     |
| [database-no-repository-lookup](docs/rules/database-no-repository-lookup.md)                               | disallow @InjectRepository, getRepositoryToken, and EntityManager.getRepository() in favor of custom repository classes                            | ✅  |     |     | 💭  |
| [database-prefer-repository](docs/rules/database-prefer-repository.md)                                     | disallow calling EntityManager methods directly for entities that have a @Repository class when the repository provides the method                 | ✅  |     |     | 💭  |
| [database-repository-definition](docs/rules/database-repository-definition.md)                             | enforce @Repository(Entity), EntityRepository inheritance, and naming conventions on custom repository classes                                     | ✅  |     |     | 💭  |
| [database-repository-registration](docs/rules/database-repository-registration.md)                         | disallow registering EntityRepository classes in @Module providers and remove redundant entities covered by DatabaseModule.forFeature repositories | ✅  |     | 🔧  | 💭  |
| [dependency-injection-parameter-name](docs/rules/dependency-injection-parameter-name.md)                   | require injected constructor parameter names to match their classes                                                                                | ✅  |     |     | 💭  |
| [graphql-field-config-from-types](docs/rules/graphql-field-config-from-types.md)                           | enforce @Field decorator type and nullable configuration from TypeScript types                                                                     | ✅  |     | 🔧  | 💭  |
| [graphql-field-definite-assignment](docs/rules/graphql-field-definite-assignment.md)                       | require definite assignment assertions on uninitialized GraphQL @Field properties                                                                  | ✅  |     | 🔧  |     |
| [graphql-no-direct-nestjs-import](docs/rules/graphql-no-direct-nestjs-import.md)                           | require importing GraphQL symbols through the Nest Boot public entry point                                                                         | ✅  |     |     |     |
| [graphql-require-description](docs/rules/graphql-require-description.md)                                   | require non-empty GraphQL descriptions on types, fields, operations, arguments, enums, unions, and scalars                                         |     | ✅  |     |     |
| [queue-processor-name](docs/rules/queue-processor-name.md)                                                 | require a processor class name to match its declared queue class                                                                                   | ✅  |     |     | 💭  |
| [test-layout](docs/rules/test-layout.md)                                                                   | enforce test and type-test file naming, test/ directory placement, and adjacent implementation stems                                               | ✅  |     |     |     |

<!-- end auto-generated rules list -->

## 迁移说明

`@nest-boot/eslint` 合并了原有的 `@nest-boot/eslint-config` 与 `@nest-boot/eslint-plugin`。迁移时将依赖统一替换为 `@nest-boot/eslint`（应用导入 `@nest-boot/eslint/app`，库导入 `@nest-boot/eslint/library`，仅使用插件规则导入 `@nest-boot/eslint` 并使用 `nestBoot.configs.recommended`），并将规则 ID 更新为 `nest-boot/<domain>-<rule>`：

| 旧规则 ID                                        | 新规则 ID                                                |
| :----------------------------------------------- | :------------------------------------------------------- |
| `@nest-boot/entity-property-config-from-types`   | `nest-boot/database-entity-property-config-from-types`   |
| `@nest-boot/entity-property-definite-assignment` | `nest-boot/database-entity-property-definite-assignment` |
| `@nest-boot/entity-property-no-spread`           | `nest-boot/database-entity-property-no-spread`           |
| `@nest-boot/graphql-field-config-from-types`     | `nest-boot/graphql-field-config-from-types`              |
| `@nest-boot/graphql-field-definite-assignment`   | `nest-boot/graphql-field-definite-assignment`            |
| `@nest-boot/queue/processor-name`                | `nest-boot/queue-processor-name`                         |
