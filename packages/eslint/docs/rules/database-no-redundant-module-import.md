# nest-boot/database-no-redundant-module-import

📝 Disallow the direct DatabaseModule import when a feature registration already provides it.

💼 This rule is enabled in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

当同一个 `@Module` 已在 `imports` 中调用 `DatabaseModule.forFeature()` 或 `forFeatureAsync()` 时，移除重复的 `DatabaseModule`。如果该模块还在 `exports` 中重新导出 `DatabaseModule`，则保留直接导入。`app` 预设另有一条规则，禁止业务模块在 `@Module.exports` 中公开数据库模块。修改模块的公开接口需要手动处理。

规则会从被检查文件的位置读取已安装的数据库包声明，只在该版本支持重新导出时提示修复。

## Examples

### Incorrect

```ts
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

@Module({
  imports: [DatabaseModule, DatabaseModule.forFeature({ entities: [Issue] })],
})
export class IssueModule {}
```

### Correct

```ts
import { DatabaseModule } from "@nest-boot/database";
import { Module } from "@nestjs/common";

@Module({
  imports: [DatabaseModule.forFeature({ entities: [Issue] })],
})
export class IssueModule {}
```
