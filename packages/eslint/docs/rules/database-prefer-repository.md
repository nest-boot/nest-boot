# nest-boot/database-prefer-repository

📝 Disallow direct EntityManager queries on entities that have a @Repository class.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

当实体已经定义了 `@Repository(Entity)` 仓储类时，禁止在服务或工具中通过 `EntityManager` 直接调用 `find`、`findOne`、`count`、`insert`、`upsert`、`nativeDelete`、`createQueryBuilder` 等查询/写入方法，应注入对应仓储类（或调用所属域 Service）；未单独定义仓储类的实体仍可直接使用 `EntityManager`，`*.repository.ts`、仓储类内部与测试文件也会跳过检查。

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

  recordAudit(log: AuditLog) {
    return this.em.find(AuditLog, { id: log.id });
  }
}
```
