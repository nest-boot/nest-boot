# nest-boot/database-entity-property-config-from-types

📝 Enforce MikroORM entity and embeddable property decorator configuration from TypeScript types.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Derives and aligns `@Property`, `@PrimaryKey`, `@Enum`, `@Embedded`, `@EncryptedProperty`, `@SearchableProperty`, and to-one relation (`@ManyToOne`, `@OneToOne`, `@TenantManyToOne`, `@UserManyToOne`, `@WorkspaceManyToOne`, and `@WorkspaceMemberManyToOne`) decorator options on MikroORM `@Entity()` and `@Embeddable()` classes directly from TypeScript property types as the single source of truth.

`@Formula()` and `@SerializedPrimaryKey()` properties, to-many relation collections (`@OneToMany()` and `@ManyToMany()`), `static` fields, `#private` fields, and undecorated `private`, `protected`, or computed properties are left unchanged.

## Rationale

TypeScript types are erased at compile time, and `reflect-metadata` cannot preserve union types, array element types, or nullability. This rule deterministically synchronizes TypeScript property types with MikroORM runtime decorators at lint time—preventing silent drift between TypeScript annotations, database column types, and `NOT NULL` constraints—and automatically adds or updates decorators and runtime imports via `eslint --fix`.

See [database-entity-property-opt](database-entity-property-opt.md) for optional inputs to `em.create()`.

MikroORM 7 hydrates `t.date` and `t.time` columns as `string` values. When storing an exact instant in time, declare `dueAt: Date | null = null` with `@Property({ type: t.datetime, length: 3, nullable: true })`.

`@EncryptedProperty()` is restricted to properties whose non-nullish type is string-compatible (`string`, string literal unions, template literal types, string enums, or `Opt<string>`). The rule infers the owning entity generic automatically, aligns `nullable`, and removes managed `type`, `columnType`, `columnTypes`, and `length` options. Explicit `EncryptedType` (or `new EncryptedType(...)`) from `@nest-boot/database-crypt` configured inside `@Property` is likewise recognized as a valid string column type.

## Examples

### Incorrect

```ts
import type { Ref } from "@mikro-orm/core";
import {
  Embeddable,
  Embedded,
  Entity,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";

enum Role {
  ADMIN = "ADMIN",
  USER = "USER",
}

@Embeddable()
class Address {
  city!: string;
}

@Entity()
class User {
  name!: string;

  @Property({ type: t.string })
  bio?: string;

  @Property()
  role!: Role;

  @Embedded()
  addresses!: Address[];

  @ManyToOne(() => User, { ref: true })
  manager: Ref<User> | null = null;
}
```

### Correct

```ts
import { type Ref, t } from "@mikro-orm/core";
import {
  Embeddable,
  Embedded,
  Entity,
  Enum,
  ManyToOne,
  Property,
} from "@mikro-orm/decorators/legacy";

enum Role {
  ADMIN = "ADMIN",
  USER = "USER",
}

@Embeddable()
class Address {
  @Property({ type: t.string })
  city!: string;
}

@Entity()
class User {
  @Property({ type: t.string })
  name!: string;

  @Property({ type: t.text, nullable: true })
  bio?: string;

  @Enum({ items: () => Role })
  role!: Role;

  @Embedded(() => Address, { array: true })
  addresses!: Address[];

  @ManyToOne(() => User, { ref: true, nullable: true })
  manager: Ref<User> | null = null;
}
```
