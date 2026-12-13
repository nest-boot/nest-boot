# nest-boot/dependency-injection-parameter-name

📝 Require injected constructor parameter names to match their classes.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Requires class-injected NestJS constructor parameters to use the `camelCase` name derived from their class name—for example, `IssueService` becomes `issueService`. The rule uses TypeScript type information to verify that a dependency is a class. For aliased class imports, the local import identifier in the current file is used (for example, `import { Mailer as NewMailer } from "@nest-boot/mailer"` becomes `newMailer`). Constructors on plain non-provider classes, as well as interface or primitive parameters without a class injection token, are unaffected.

Both the `app` and `library` presets enable this rule. It covers constructors on `@Queue()`, `@Job()`, and `@Processor()` providers from `@nest-boot/queue`. When a class is explicitly passed to `@Inject(Token)`, the parameter name follows the local name of `Token` in the current file. String tokens, Symbol tokens, repository tokens, and context-named ORM tokens may use custom parameter names.

## Options

<!-- begin auto-generated rule options list -->

| Name      | Description                                                         | Type   |
| :-------- | :------------------------------------------------------------------ | :----- |
| `aliases` | Map dependency names in the current file to custom parameter names. | Object |

<!-- end auto-generated rule options list -->

The `recommended` configuration maps `EntityManager` to `em`, `MikroORM` to `orm`, and `ConnectionManager` to `cm`. Projects can override `aliases` after spreading a preset, listing all desired aliases keyed by the local dependency name in the file:

```js
{
  files: ["**/*.{ts,mts,cts,tsx}"],
  rules: {
    "nest-boot/dependency-injection-parameter-name": [
      "error",
      {
        aliases: {
          EntityManager: "em",
          MikroORM: "orm",
          ConnectionManager: "cm",
          ConfigService: "config",
        },
      },
    ],
  },
}
```

## Examples

### Incorrect

```ts
import { Injectable } from "@nestjs/common";

class IssueService {}

@Injectable()
class Worker {
  constructor(private readonly service: IssueService) {}
}
```

### Correct

```ts
import { Injectable } from "@nestjs/common";

class IssueService {}
class EntityManager {}
class MikroORM {}
class ConnectionManager {}

@Injectable()
class Worker {
  constructor(
    private readonly issueService: IssueService,
    private readonly entityManager: EntityManager,
    private readonly mikroORM: MikroORM,
    private readonly connectionManager: ConnectionManager,
  ) {}
}
```
