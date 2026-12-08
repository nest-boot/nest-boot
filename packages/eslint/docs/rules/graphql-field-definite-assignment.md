# nest-boot/graphql-field-definite-assignment

📝 Require definite assignment assertions on uninitialized GraphQL @Field properties.

💼 This rule is enabled in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

Requires definite assignment assertions (`!`) on non-optional `@Field`-decorated properties without initializers in `@ObjectType()`, `@InputType()`, and `@ArgsType()` classes.

## Examples

### Incorrect

```ts
import { Field, ObjectType } from "@nest-boot/graphql";

@ObjectType()
class User {
  @Field(() => String)
  name: string;

  @Field(() => Date)
  createdAt: Date;
}
```

### Correct

```ts
import { Field, ObjectType } from "@nest-boot/graphql";

@ObjectType()
class User {
  @Field(() => String)
  name!: string;

  @Field(() => String, { nullable: true })
  bio?: string;

  @Field(() => Date)
  createdAt: Date = new Date();
}
```
