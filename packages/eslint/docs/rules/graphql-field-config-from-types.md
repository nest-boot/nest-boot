# nest-boot/graphql-field-config-from-types

📝 Enforce @Field decorator type and nullable configuration from TypeScript types.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Uses TypeScript property types as the single source of truth to generate and synchronize `@Field` return-type callbacks and `nullable` options (including list element nullability `items` and `itemsAndList`) on `@ObjectType()`, `@InputType()`, and `@ArgsType()` classes, while requiring explicit exclusion decorators such as `@HideField()` for non-exposed properties.

Internal properties that must not be exposed in the GraphQL schema (such as credentials or server-only persistence fields) must carry `@HideField()` (or a decorator configured as `"ignore"` / `"remove"` via the `decorators` option).

String and number arrays named `ids` or ending in `Ids` or `IDs` use `[ID]`, including `postIds` and `pageIDs`. Arrays named `*IdsTo<Action>`, such as `memberIdsToAdd` and `labelIdsToRemove`, use `[ID]`. The action starts with a capital letter.

## Options

<!-- begin auto-generated rule options list -->

| Name         | Description                                                                                                                                                                                             | Type   | Default                                                                                                       |
| :----------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----- | :------------------------------------------------------------------------------------------------------------ |
| `decorators` | Configure behavior for each decorator. ignore: skip checks; remove: remove @Field. Default: { HideField: 'remove', OneToOne: 'remove', OneToMany: 'remove', ManyToOne: 'remove', ManyToMany: 'remove' } | Object | `{ HideField: "remove", OneToOne: "remove", OneToMany: "remove", ManyToOne: "remove", ManyToMany: "remove" }` |

<!-- end auto-generated rule options list -->

Customize how sibling property decorators are handled via `decorators` (`"remove"` automatically strips redundant `@Field` decorators; `"ignore"` skips checking the property).

## Examples

### Incorrect

```ts
import { Field, HideField, ObjectType } from "@nest-boot/graphql";

@ObjectType()
class User {
  id!: string;

  @Field(() => String)
  nickname?: string;

  @Field(() => [String])
  tags!: (string | null)[];

  @HideField()
  @Field(() => String)
  passwordHash!: string;
}
```

### Correct

```ts
import { Field, HideField, ID, ObjectType } from "@nest-boot/graphql";

@ObjectType()
class User {
  @Field(() => ID)
  id!: string;

  @Field(() => String, { nullable: true })
  nickname?: string;

  @Field(() => [String], { nullable: "items" })
  tags!: (string | null)[];

  @HideField()
  passwordHash!: string;
}
```
