# nest-boot/database-prefer-repository

📝 Disallow calling EntityManager methods directly for entities that have a @Repository class when the repository provides the method.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

当实体已经定义了 `@Repository(Entity)` 仓储类时，禁止在服务或工具中通过 `EntityManager` 直接调用仓储层已提供的方法（包括 `find*`、`count*`、`create`、`assign`、`getReference`、`populate`、`canPopulate`、`map`、`merge`、`insert*`、`upsert*`、`nativeUpdate`、`nativeDelete`、`createQueryBuilder`、`qb`），应注入对应仓储类（或调用所属域 Service）；`persist`、`remove`、`flush`、`transactional` 等仅存在于 `EntityManager` 的工作单元方法仍直接通过 `EntityManager` 调用；未单独定义仓储类的实体、`*.repository.ts`、仓储类与 `EventSubscriber` 实现类内部及测试文件也会跳过检查。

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
