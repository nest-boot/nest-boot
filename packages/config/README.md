# @nest-boot/config

Environment configuration module for Nest Boot built on `@nestjs/config`.

## Usage

Register `ConfigModule.forRoot()` (or `ConfigModule.forRoot(options)` / `ConfigModule.forRootAsync(options)`) once in `AppModule`, and import static `ConfigModule` directly in any feature module that injects `ConfigService` to load `.env` (or `.testing.env` when `NODE_ENV=testing`) with variable expansion and caching enabled by default:

```ts
import { ConfigModule } from "@nest-boot/config";
import { Module } from "@nestjs/common";

@Module({
  imports: [ConfigModule],
})
export class FeatureModule {}
```

Register namespaced factories per module via `ConfigModule.forFeature(factory)`.
