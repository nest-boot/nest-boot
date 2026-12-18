# @nest-boot/config

Import the static `ConfigModule` in each Nest module that injects `ConfigService`.

```ts
import { ConfigModule } from "@nest-boot/config";
import { Module } from "@nestjs/common";

@Module({ imports: [ConfigModule] })
export class FeatureModule {}
```

On first access through Nest or a static method, `process.loadEnvFile()` loads the working directory's optional `.env` file in every environment. Existing environment variables take precedence and `${VAR}` is literal text. `ConfigService.get("PORT", "3000")` reads the current value. Use `getOrThrow("DATABASE_URL")` for a required value.

Standalone scripts can read the same singleton directly.

```ts
import { ConfigService } from "@nest-boot/config";

const port = Number(ConfigService.get("PORT", "3000"));
const databaseUrl = ConfigService.getOrThrow("DATABASE_URL");
```

The read-only `ConfigService.debug` and the injected `configService.debug` return the same boolean. Setting `DEBUG` to the exact string `"true"` forces debug mode on. Otherwise, debug mode is enabled whenever `NODE_ENV` differs from `production`, including when it is unset. Setting `DEBUG=false` alone leaves this default in effect.
