# nest-boot/database-prefer-unit-of-work

📝 Require Unit of Work writes for MikroORM entity lifecycle events.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Modify managed entities, use `persist()` or `remove()`, then flush. Direct writes such as `upsert()`, `nativeUpdate()` and QueryBuilder updates can skip lifecycle subscribers and leave gaps in history.

The recommended preset excludes tests. For an atomic update, explain the concurrency requirement in a line-level suppression.

## Examples

### Incorrect

```ts
import type { SqlEntityRepository } from "@mikro-orm/sql";

declare const books: SqlEntityRepository<{ id: number; title: string }>;
await books.nativeUpdate({ id: 1 }, { title: "Revised" });
await books.createQueryBuilder().delete({ id: 2 }).execute();
```

### Correct

```ts
import type { EntityManager } from "@mikro-orm/core";
import type { SqlEntityRepository } from "@mikro-orm/sql";

declare const em: EntityManager;
declare const books: SqlEntityRepository<{ id: number; title: string }>;
const book = await books.findOneOrFail({ id: 1 });
book.title = "Revised";
em.remove(await books.findOneOrFail({ id: 2 }));
await em.flush();
```
