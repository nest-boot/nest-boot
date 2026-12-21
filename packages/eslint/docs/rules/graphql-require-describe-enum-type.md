# nest-boot/graphql-require-describe-enum-type

📝 Require describeEnumType beside static GraphQL enums and register the enum directly.

<!-- end auto-generated rule header -->

Call `describeEnumType` once at module scope after declaring a regular TypeScript `enum` in the same file. Export the enum and register it directly with `GraphQLModule.forFeature`. Vite reloads the enum and its metadata together.

The recommended preset disables this rule in TypeScript tests. Use `graphql-require-description` to check the documentation itself.

## Examples

### Incorrect

```ts
import { GraphQLModule } from "@nest-boot/graphql";
import { Status } from "./status.enum.js";

GraphQLModule.forFeature({
  enums: [{ type: Status, name: "Status", valuesMap: {} }],
});
```

### Correct

```ts
import { describeEnumType } from "@nest-boot/graphql";

export enum Status {
  READY = "ready",
}

describeEnumType(Status, {
  name: "Status",
  description: "Lifecycle status.",
  valuesMap: { READY: { description: "Ready for use." } },
});
```

```ts
import { GraphQLModule } from "@nest-boot/graphql";
import { Status } from "./status.enum.js";

GraphQLModule.forFeature({ enums: [Status] });
```
