# nest-boot/database-repository-registration

📝 Disallow registering EntityRepository classes in @Module providers and remove redundant entities covered by DatabaseModule.forFeature repositories.

💼 This rule is enabled in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

禁止将自定义 Repository 直接加入 `@Module({ providers })`（此类 provider 须通过 `DatabaseModule.forFeature({ repositories })` 工厂创建），并在同一个 `DatabaseModule.forFeature()` 中自动移除已被 `repositories` 覆盖的冗余 `entities` 声明。

## 常见错误说明

直接写 `providers: [UserRepository]` 会导致 Nest 在启动时无法解析底层 `(em, entityName)` 构造参数并抛出注入异常，应统一通过 `DatabaseModule.forFeature({ repositories: [UserRepository] })` 注册与导出。

## Examples

### Incorrect

```ts
import {
  BaseEntity,
  DatabaseModule,
  EntityRepository,
  Repository,
} from "@nest-boot/database";
import { Module } from "@nestjs/common";

class User extends BaseEntity {}

@Repository(User)
class UserRepository extends EntityRepository<User> {}

@Module({
  imports: [
    DatabaseModule.forFeature({
      entities: [User],
      repositories: [UserRepository],
    }),
  ],
})
class UserModule {}
```

### Correct

```ts
import {
  BaseEntity,
  DatabaseModule,
  EntityRepository,
  Repository,
} from "@nest-boot/database";
import { Module } from "@nestjs/common";

class User extends BaseEntity {}

@Repository(User)
class UserRepository extends EntityRepository<User> {}

@Module({
  imports: [
    DatabaseModule.forFeature({
      repositories: [UserRepository],
    }),
  ],
})
class UserModule {}
```
