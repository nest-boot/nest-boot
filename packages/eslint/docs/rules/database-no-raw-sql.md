# nest-boot/database-no-raw-sql

📝 Disallow raw SQL execution on MikroORM entity managers, connections and drivers.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Prefer `findOne()` and `find()` for reads. Use QueryBuilder for complex queries. Its `execute()` is allowed.

The recommended preset excludes tests. If raw SQL is necessary, use the repository’s `this.em.execute()` to preserve the session and explain why in a line-level suppression.

## Examples

### Incorrect

```ts
import type { SqlEntityManager } from "@mikro-orm/sql";

declare const em: SqlEntityManager;
await em.execute("select * from book where id = ?", [1]);
await em.getConnection().execute("select * from book");
await em.getDriver().execute("select * from book");
```

### Correct

```ts
import type { EntityRepository } from "@nest-boot/database";

declare const books: EntityRepository<{ id: number }>;
await books.findOne({ id: 1 });
await books.find({});
```
