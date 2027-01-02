# nest-boot/database-entity-property-opt

📝 Require Opt<T> for initialized non-nullable entity properties and remove redundant nullable wrappers.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Mark initialized non-nullable properties on `@Entity()` and `@Embeddable()` classes (including initialized `@Embedded()` properties) with MikroORM's `Opt<T>` so callers can omit them in `em.create()`. Nullable properties are already optional on creation. Remove redundant wrappers and keep `null` in their types.

The fix reuses imported aliases and adds a missing `Opt` import. It leaves initialized relation collections, `@Formula()`, `@SerializedPrimaryKey()`, `static` / `#private` fields, and undecorated non-public or computed properties alone. The separate [database-entity-property-config-from-types](database-entity-property-config-from-types.md) rule manages decorator options.

## Examples

### Incorrect

```ts
import type { Opt } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";

@Entity()
class User {
  enabled: boolean = true;
  bio: Opt<string> | null = null;
}
```

### Correct

```ts
import type { Opt } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";

@Entity()
class User {
  enabled: Opt<boolean> = true;
  bio: string | null = null;
}
```
