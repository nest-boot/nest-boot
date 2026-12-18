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

const port = ConfigService.getNumber("PORT", 3000);
const secure = ConfigService.getBoolean("SMTP_SECURE", false);
const databaseUrl = ConfigService.getOrThrow("DATABASE_URL");
```

The static methods and the injected service follow the same rules.

- `getNumber` accepts nonblank strings that convert to finite numbers with `Number()`. Leading and trailing whitespace, a sign and scientific notation are supported. For example, `" +42 "` yields `42` and `"-1e3"` yields `-1000`. Blank values, `"1 2"`, `NaN` and infinities are invalid. Validate domain limits such as port ranges at the call site.
- Both `getBoolean` and `getBooleanOrThrow` ignore case and surrounding whitespace. They accept `true`, `1`, `false` and `0`. For example, `" TrUe "` yields `true`. Values such as `"yes"`, `"off"` and `"tr ue"` are invalid.
- Missing or invalid settings use the supplied fallback of the same type. Without a fallback, the optional readers return `undefined` and `getNumberOrThrow` and `getBooleanOrThrow` throw a `TypeError` naming the key.

## Environment flags

Read the same boolean flags on the injected service or the class, for example `configService.isDebug` or `ConfigService.isDebug`. The getters read current values on each access.

| Flag            | When it is true                                               |
| --------------- | ------------------------------------------------------------- |
| `isProduction`  | `NODE_ENV` is `production`.                                   |
| `isDevelopment` | `NODE_ENV` is `development`, empty or unset.                  |
| `isTesting`     | `NODE_ENV` is exactly `testing`.                              |
| `isDebug`       | `DEBUG=true`, or outside production when no override applies. |

Only the exact strings `"true"` and `"false"` override the debug default. With `DEBUG=false`, debugging is off even in development. With `DEBUG=true`, debugging is on even in production. If `DEBUG` is unset or has any other value, `isDebug` defaults to `!isProduction`.

`DEBUG` leaves all three environment flags unchanged. For example, `NODE_ENV=test` and `NODE_ENV=staging` both leave all three flags false.
