# nest-boot/database-prefer-repository

📝 Disallow calling EntityManager methods directly for entities that have a @Repository class when the repository provides the method.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

When an entity defines a `@Repository(Entity)` repository class, disallows calling repository-provided methods directly through `EntityManager` in services or utilities—including `find*`, `count*`, `create`, `assign`, `getReference`, `populate`, `canPopulate`, `map`, `merge`, `insert*`, `upsert*`, `nativeUpdate`, `nativeDelete`, `createQueryBuilder`, and `qb`. Inject the entity's repository class (or call its owning domain Service) instead. Unit-of-work operations that exist only on `EntityManager` (`persist`, `remove`, `flush`, `transactional`, etc.) continue to be called on `EntityManager`. Entities without a custom repository class, `*.repository.ts` files, repository subclasses, `EventSubscriber` implementations, and test files are skipped.

## Examples

### Incorrect

```ts
import { EntityManager } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";

@Entity()
class User extends BaseEntity {
  id!: string;
}

@Repository(User)
class UserRepository extends EntityRepository<User> {}

export class UserService {
  constructor(private readonly em: EntityManager) {}

  findById(id: string) {
    return this.em.findOne(User, { id });
  }

  createUser(id: string) {
    const user = this.em.create(User, { id });
    this.em.persist(user);
    return user;
  }
}
```

### Correct

```ts
import { EntityManager } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";

@Entity()
class User extends BaseEntity {
  id!: string;
}

@Entity()
class AuditLog extends BaseEntity {
  id!: string;
}

@Repository(User)
class UserRepository extends EntityRepository<User> {}

export class UserService {
  constructor(
    private readonly em: EntityManager,
    private readonly userRepository: UserRepository,
  ) {}

  findById(id: string) {
    return this.userRepository.findOne({ id });
  }

  createUser(id: string) {
    const user = this.userRepository.create({ id });
    this.em.persist(user);
    return user;
  }

  recordAudit(log: AuditLog) {
    return this.em.find(AuditLog, { id: log.id });
  }
}
```
