# @nest-boot/config

Environment configuration module for Nest Boot built on `@nestjs/config`.

## Usage

Import `ConfigModule` directly in any module that injects `ConfigService` to load `.env` (or `.testing.env` when `NODE_ENV=testing`) with variable expansion and caching enabled by default:

```ts
import { ConfigModule } from "@nest-boot/config";
import { Module } from "@nestjs/common";

@Module({
  imports: [ConfigModule],
})
export class FeatureModule {}
```

Override preset options at the application root via `ConfigModule.forRoot(options)` or `ConfigModule.forRootAsync(options)`, or register namespaced factories per module via `ConfigModule.forFeature(factory)`.
