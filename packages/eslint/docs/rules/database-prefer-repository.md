# nest-boot/database-prefer-repository

📝 Require repositories for entity access outside persistence implementations.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Services use repositories for queries and entity construction. Inject `EntityManager` for `transactional`, `persist`, `remove` and `flush`. Entry points call services.

Repositories, subscribers and tests can access the manager directly. [Raw SQL](database-no-raw-sql.md) and [direct writes](database-prefer-unit-of-work.md) have separate checks.

## Examples

### Incorrect

```ts
import { EntityManager } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";

@Entity()
class User extends BaseEntity {
  id!: string;
}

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
