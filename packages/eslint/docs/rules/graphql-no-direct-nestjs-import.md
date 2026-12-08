# nest-boot/graphql-no-direct-nestjs-import

📝 Require importing GraphQL symbols through the Nest Boot public entry point.

💼 This rule is enabled in the ✅ `recommended` config.

<!-- end auto-generated rule header -->

Requires application, library, and test code to import GraphQL decorators, scalars, and types through the `@nest-boot/graphql` public entry point instead of `@nestjs/graphql`. Only `@nest-boot/graphql` itself accesses the upstream `@nestjs/graphql` package directly (compatibility tests comparing against upstream NestJS behavior may suppress this rule on the import line with an explanatory comment).

## Examples

### Incorrect

```ts
import { Field, ObjectType } from "@nestjs/graphql";
```

### Correct

```ts
import { Field, ObjectType } from "@nest-boot/graphql";
```
