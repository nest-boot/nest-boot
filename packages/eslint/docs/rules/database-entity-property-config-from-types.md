# nest-boot/database-entity-property-config-from-types

📝 Enforce @Property and @Enum decorator configuration from TypeScript types and require Opt<T> on initialized properties.

💼 This rule is enabled in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Derives and aligns `@Property`, `@PrimaryKey`, `@Enum`, `@EncryptedProperty`, and `@SearchableProperty` decorator options on MikroORM `@Entity()` classes directly from TypeScript property types as the single source of truth, and requires `Opt<T>` on non-nullable properties with default initializers.

## Rationale

TypeScript types are erased at compile time, and `reflect-metadata` cannot preserve union types, array element types, or nullability. This rule deterministically synchronizes TypeScript property types with MikroORM runtime decorators at lint time—preventing silent drift between TypeScript annotations, database column types, and `NOT NULL` constraints—and automatically adds or updates decorators and runtime imports via `eslint --fix`.

Nullable properties are already optional in MikroORM's `em.create()` input types. Declare calendar-date fields such as `dueDate: string | null = null` with `@Property({ type: t.date, nullable: true })`. Wrapping nullable fields as `Opt<string> | null` is redundant, and `Opt<string | null>` drops `null` under strict mode; the rule autofixes both forms. Non-nullable properties with default initializers continue to use `Opt<T>`.

MikroORM 7 hydrates `t.date` and `t.time` columns as `string` values. When storing an exact instant in time, declare `dueAt: Date | null = null` with `@Property({ type: t.datetime, nullable: true })`.

`@EncryptedProperty()` is restricted to properties whose non-nullish type is string-compatible (`string`, string literal unions, template literal types, string enums, or `Opt<string>`). The rule infers the owning entity generic automatically, aligns `nullable`, and removes managed `type`, `columnType`, `columnTypes`, and `length` options. Explicit `EncryptedType` (or `new EncryptedType(...)`) from `@nest-boot/database-crypt` configured inside `@Property` is likewise recognized as a valid string column type.

## Examples

### Incorrect

```ts
import { Entity, Property } from "@mikro-orm/decorators/legacy";

enum Role {
  Admin = "admin",
  User = "user",
}

@Entity()
class User {
  name!: string;

  @Property({ type: t.string })
  bio?: string;

  @Property()
  role!: Role;

  @Property({ type: t.boolean })
  isActive: boolean = true;
}
```

### Correct

```ts
import { type Opt, t } from "@mikro-orm/core";
import { Entity, Enum, Property } from "@mikro-orm/decorators/legacy";

enum Role {
  Admin = "admin",
  User = "user",
}

@Entity()
class User {
  @Property({ type: t.string })
  name!: string;

  @Property({ type: t.text, nullable: true })
  bio?: string;

  @Enum({ items: () => Role })
  role!: Role;

  @Property({ type: t.boolean })
  isActive: Opt<boolean> = true;
}
```
