# nest-boot/database-repository-definition

📝 Enforce repository naming, entity binding, and MikroORM-managed construction.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

For an entity named `User`, declare `@Repository(User) class UserRepository extends EntityRepository<User>`. Keep the binding on the repository and omit `repository` from `@Entity()`.

## Why the constructor matters

Nest calls the factory installed by `@Repository(User)`. MikroORM creates and caches the repository, supplying the entity manager and entity target. Nest does not resolve constructor parameters or inject properties on this instance.

- Omit `@Injectable()`, explicit constructors, and Nest property decorators `@Inject()` and `@Optional()`. This also applies to abstract repository bases.
- Inject dependencies into the service and pass query values to repository methods.
- Reserve the static names `provide`, `inject`, `useFactory`, `useClass`, `useValue`, and `useExisting` for Nest provider registration. Rename conflicting static fields, methods, or accessors. Instance members and JavaScript private names such as `#provide` are allowed.

## Accessing the repository manager

Use `this.em` inside repositories. The rule fixes plain, inherited `this.getEntityManager()` calls. In services, inject `EntityManager` directly. For `repository.withManager(fork)`, use that fork for the transaction and flush.

## Examples

### Incorrect

```ts
import { EntityRepository, Repository } from "@nest-boot/database";
import { User } from "../entities/user.entity.js";

@Repository(User)
class UserRepository extends EntityRepository<User> {
  inTransaction() {
    return this.getEntityManager().isInTransaction();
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
class UserRepository extends EntityRepository<User> {
  inTransaction() {
    return this.em.isInTransaction();
  }
}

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
