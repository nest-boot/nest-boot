# nest-boot/graphql-no-direct-nestjs-import

📝 Require importing GraphQL symbols through the Nest Boot public entry point.

💼 This rule is enabled in the ✅ `recommended` config.

<!-- end auto-generated rule header -->

业务代码和测试统一通过 `@nest-boot/graphql` 公共入口导入 GraphQL 装饰器、标量与类型。GraphQL 适配包可直接访问上游模块。需要与 Nest 原版做对照的兼容性测试，可以在对应的导入行禁用这条规则并说明原因。

## Examples

### Incorrect

```ts
import { Field, ObjectType } from "@nestjs/graphql";
```

### Correct

```ts
import { Field, ObjectType } from "@nest-boot/graphql";
```
