# nest-boot/graphql-require-describe-enum-type

📝 Require describeEnumType beside static GraphQL enums and register the enum directly.

<!-- end auto-generated rule header -->

Call `describeEnumType` once at module scope in the file that declares the enum. Export the enum and pass it directly to `GraphQLModule.forFeature`. Vite then reloads the enum and its metadata together.

The rule checks static options passed to `forFeature` and standalone definitions with `type` and `valuesMap` in enum files. It checks local enum registrations and reports misplaced or duplicate calls. It does not follow imports into other files. Dynamic contributions with `values` remain supported.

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
