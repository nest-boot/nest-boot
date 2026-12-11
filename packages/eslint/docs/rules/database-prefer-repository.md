# nest-boot/database-prefer-repository

📝 Require repositories for entity access outside persistence implementations.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Use a repository for entity queries, writes, query builders and raw SQL. Services inject the entity's repository and declare one if needed. Resolvers and other entry points call the owning service. This also applies to standalone functions, regardless of whether a repository has been declared.

The rule checks methods declared by MikroORM's `EntityManager`. It permits transaction and unit-of-work operations such as `transactional`, `persist`, `remove` and `flush`. Repository implementations, MikroORM event subscribers and tests retain direct manager access.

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
