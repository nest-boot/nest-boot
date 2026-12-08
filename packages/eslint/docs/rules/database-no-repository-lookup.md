# nest-boot/database-no-repository-lookup

📝 Disallow @InjectRepository, getRepositoryToken, and EntityManager.getRepository() in favor of custom repository classes.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Requires direct constructor injection of custom Repository classes extending `EntityRepository` from `@nest-boot/database` and decorated with `@Repository(Entity)`, disallowing `@InjectRepository()`, `getRepositoryToken()`, `em.getRepository()`, and `em.repo()`.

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
