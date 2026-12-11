# nest-boot/database-prefer-repository

📝 Require services to use repositories for entity access and prefer existing entity repositories elsewhere.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

In a `*.service.ts` file or a `*Service` class, use an injected repository for entity reads, writes, query builders and raw SQL. Declare and register a repository when the entity has none. Continue to use `EntityManager` for transactions and unit-of-work operations such as `persist`, `remove`, and `flush`. Outside services the rule flags direct entity operations when a repository already exists. Repository implementations, MikroORM event subscribers, and tests are exempt.

In this monorepo, existing violations are recorded per file in package-local `eslint-suppressions.json` files. ESLint reports violations above those counts. As a service migrates to repositories, run `pnpm exec eslint . --prune-suppressions` in its package and commit the reduced baseline.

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
}
```
