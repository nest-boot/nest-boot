# nest-boot/database-repository-registration

📝 Disallow registering EntityRepository classes in @Module providers and remove redundant entities covered by DatabaseModule.forFeature repositories.

💼 This rule is enabled in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Disallows registering custom `EntityRepository` classes directly in `@Module({ providers })` (they must be created through the `DatabaseModule.forFeature({ repositories })` factory) and automatically removes redundant `entities` entries already covered by `repositories` within the same `DatabaseModule.forFeature()` call.

## Why Direct Provider Registration Fails

Listing `providers: [UserRepository]` causes NestJS to instantiate the repository directly without MikroORM's `(em, entityName)` constructor arguments, throwing a dependency-injection error at startup. Register and export repositories exclusively via `DatabaseModule.forFeature({ repositories: [UserRepository] })`.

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
