# nest-boot/database-no-filters

📝 Disallow implicit MikroORM filters.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

GraphQL connections disable MikroORM filters. Use explicit `where` conditions for business rules and database RLS for row isolation.

The rule checks `@Filter`, filter registration and application methods, and typed MikroORM `filters` options. It allows `filters: false`. The recommended preset excludes tests.

## Examples

### Incorrect

```ts
import { Filter } from "@mikro-orm/decorators/legacy";

@Filter({ name: "published", cond: { published: true } })
class Book {}

await books.find({}, { filters: ["published"] });
```

### Correct

```ts
await books.find({ published: true });
```
