# nest-boot/common-no-direct-nest-factory

📝 Require importing NestFactory from @nest-boot/common.

💼 This rule is enabled in the ✅ `recommended` config.

<!-- end auto-generated rule header -->

Import `NestFactory` from `@nest-boot/common` in HTTP, CLI, worker and other application entry points. This allows the framework to reject repeated startup attempts in a process. Other Nest core exports such as `ModuleRef` can still be imported from `@nestjs/core`.

Use `repl` from `@nest-boot/repl` for interactive sessions. The native Nest REPL starts an unguarded application context.

## Examples

### Incorrect

```ts
import { NestFactory } from "@nestjs/core";
```

### Correct

```ts
import { NestFactory } from "@nest-boot/common";
import { ModuleRef } from "@nestjs/core";
```

Enabled in the recommended, app and library TypeScript presets.
