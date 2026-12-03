# nest-boot/database-repository-definition

📝 Enforce @Repository(Entity), EntityRepository inheritance, and naming conventions on custom repository classes.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

统一在自定义 Repository 类上继承 `EntityRepository`、标注 `@Repository(Entity)` 并保持类名为 `${Entity}Repository`，禁止 `@Entity({ repository })` 与 `@Injectable()`。

## Examples

### Incorrect

```ts
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";
import { Injectable } from "@nestjs/common";

@Entity({ repository: () => UserRepository })
class Account extends BaseEntity {}

class Other extends BaseEntity {}

@Injectable()
@Repository(Account)
class UserRepository extends EntityRepository<Other> {}
```

### Correct

```ts
import { Entity } from "@mikro-orm/decorators/legacy";
import { BaseEntity, EntityRepository, Repository } from "@nest-boot/database";

@Entity()
class User extends BaseEntity {}

@Repository(User)
class UserRepository extends EntityRepository<User> {}
```
