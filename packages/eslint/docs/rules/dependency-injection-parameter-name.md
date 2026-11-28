# nest-boot/dependency-injection-parameter-name

📝 Require injected constructor parameter names to match their classes.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Nest 构造器中按类注入的参数使用对应的类名转成的小驼峰名称，例如 `IssueService` 对应 `issueService`。规则通过 TypeScript 确认依赖是一个类。对于导入的类，使用当前文件的导入名，例如 `import { Mailer as NewMailer } from "@nest-boot/mailer"` 对应 `newMailer`。普通类的构造器，以及没有类注入令牌的接口和基本类型参数，都不受这条规则约束。

应用和库预设都启用此规则。显式使用类作为注入令牌时，按令牌在当前文件中的名称命名。字符串、Symbol、仓储令牌和指定上下文的 ORM 令牌可使用各自的参数名。

## Options

<!-- begin auto-generated rule options list -->

| Name      | Description                                                         | Type   |
| :-------- | :------------------------------------------------------------------ | :----- |
| `aliases` | Map dependency names in the current file to custom parameter names. | Object |

<!-- end auto-generated rule options list -->

`recommended` 配置提供 `em`（`EntityManager`）、`orm`（`MikroORM`）和 `cm`（`ConnectionManager`）。项目可以在预设后提供自己的 `aliases`，以当前文件中的依赖名为键，列出希望生效的全部别名。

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
