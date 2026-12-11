# nest-boot/database-repository-definition

📝 Enforce repository naming, entity binding, and MikroORM-managed construction.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

For an entity named `User`, declare `@Repository(User) class UserRepository extends EntityRepository<User>`. Keep the binding on the repository and omit `repository` from `@Entity()`. The rule also supports `mixinLoadBy(EntityRepository<User>, ...)`.

## Why the constructor matters

Nest calls the factory installed by `@Repository(User)`. MikroORM creates and caches the repository, supplying the entity manager and entity target. Nest does not resolve constructor parameters or inject properties on this instance.

- Omit `@Injectable()`, explicit constructors, and Nest property decorators `@Inject()` and `@Optional()`. This also applies to abstract repository bases.
- Inject dependencies into the service and pass query values to repository methods.
- Reserve the static names `provide`, `inject`, `useFactory`, `useClass`, `useValue`, and `useExisting` for Nest provider registration. Rename conflicting static fields, methods, or accessors. Instance members and JavaScript private names such as `#provide` are allowed.

## Examples

### Incorrect

```ts
import { EntityManager } from "@mikro-orm/core";
import { EntityRepository, Repository } from "@nest-boot/database";
import { Inject, Injectable } from "@nestjs/common";
import { User } from "../entities/user.entity.js";

@Injectable()
@Repository(User)
class UserRepository extends EntityRepository<User> {
  static provide = "users";

  @Inject("USER_LIMIT")
  private readonly limit!: number;

  constructor(em: EntityManager) {
    super(em, User);
  }

  list() {
    return this.findAll({ limit: this.limit });
  }
}
```

### Correct

```ts
import {
  DatabaseModule,
  EntityRepository,
  Repository,
} from "@nest-boot/database";
import { Inject, Injectable, Module } from "@nestjs/common";
import { User } from "../entities/user.entity.js";

@Repository(User)
class UserRepository extends EntityRepository<User> {}

@Injectable()
class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    @Inject("USER_LIMIT") private readonly limit: number,
  ) {}

  list() {
    return this.userRepository.findAll({ limit: this.limit });
  }
}

@Module({
  imports: [DatabaseModule],
  providers: [
    UserRepository,
    UserService,
    { provide: "USER_LIMIT", useValue: 50 },
  ],
})
class UserModule {}
```
