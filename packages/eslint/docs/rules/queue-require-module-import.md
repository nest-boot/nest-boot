# nest-boot/queue-require-module-import

📝 Require importing QueueModule in @Module definitions that register @Queue() providers.

💼 This rule is enabled in the ✅ `recommended` config.

💭 This rule requires [type information](https://typescript-eslint.io/linting/typed-linting).

<!-- end auto-generated rule header -->

Requires every `@Module({ providers })` registering a `@Queue()` class (or `BaseQueue` subclass) to also import `QueueModule` (or `QueueModule.forRoot(...)` / `QueueModule.forRootAsync(...)`) in `@Module({ imports })`.

## Why Direct `QueueModule` Import Is Required

`QueueModule` is a non-global singleton-core module. `BaseQueue` binds root queue configuration (`REDIS_URL`, `QUEUE_PREFIX`, and `defaultJobOptions`) through an `@Optional() @Inject(QUEUE_OPTIONS_BINDER)` token exported by `QueueModule`. When a feature module provides `EmailQueue` without importing `QueueModule`, NestJS silently omits `QUEUE_OPTIONS_BINDER` and falls back to bare unprefixed BullMQ defaults.

## Examples

### Incorrect

```ts
import { BaseQueue, Queue } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

@Queue("email")
class EmailQueue extends BaseQueue {}

@Module({
  providers: [EmailQueue],
})
class EmailModule {}
```

### Correct

```ts
import { BaseQueue, Queue, QueueModule } from "@nest-boot/queue";
import { Module } from "@nestjs/common";

@Queue("email")
class EmailQueue extends BaseQueue {}

@Module({
  imports: [QueueModule],
  providers: [EmailQueue],
})
class EmailModule {}
```
