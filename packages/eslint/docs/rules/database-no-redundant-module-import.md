# nest-boot/database-no-redundant-module-import

📝 Disallow the direct DatabaseModule import when a feature registration already provides it.

💼 This rule is enabled in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

Removes a redundant direct `DatabaseModule` entry from `@Module({ imports })` when the same module already registers `DatabaseModule.forFeature()` or `DatabaseModule.forFeatureAsync()`. If the module also re-exports `DatabaseModule` in `exports`, the direct import is preserved (note that the `app` preset enforces a separate rule disallowing domain modules from re-exporting `DatabaseModule`; updating a module's public exports requires manual review).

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
