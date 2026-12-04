# nest-boot/database-no-repository-lookup

📝 Disallow @InjectRepository, getRepositoryToken, and EntityManager.getRepository() in favor of custom repository classes.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

统一使用继承自 `@nest-boot/database` `EntityRepository` 并标注 `@Repository(Entity)` 的自定义 Repository 类进行直接构造注入，禁止使用 `@InjectRepository()`、`getRepositoryToken()` 以及 `em.getRepository()` / `em.repo()`。

## Examples

### Incorrect

```ts
import { EntityManager } from "@mikro-orm/core";
import { InjectRepository } from "@mikro-orm/nestjs";

class User {}

class UserService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: unknown,
    private readonly em: EntityManager,
  ) {}

  findAll() {
    return this.em.getRepository(User).findAll();
  }
}
```

### Correct

```ts
class UserRepository {}

class UserService {
  constructor(private readonly userRepository: UserRepository) {}
}
```
