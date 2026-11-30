# @nest-boot/storage-graphql

GraphQL adapter (`StorageGraphQLModule`) exposing the `createTemporaryFileUploadUrls` mutation for `@nest-boot/storage`.

## Usage

Import `StorageGraphQLModule` directly for default registration (without `@Public()`), or use `StorageGraphQLModule.forRoot(options)` / `StorageGraphQLModule.forRootAsync(options)` to attach class `decorators` (such as `@Can()`, `@SkipThrottle()`, `@UseGuards()`, or `@UseInterceptors()`):

```ts
import { UseGuards } from "@nestjs/common";
import { StorageGraphQLModule } from "@nest-boot/storage-graphql";

StorageGraphQLModule.forRoot({
  decorators: [UseGuards(UploadRateLimitGuard)],
});
```

Authentication is enforced by your application's configured authentication guard (for example `@nest-boot/auth`'s global guard or a guard supplied via `UseGuards(...)`), not by `StorageGraphQLModule` alone. Only pass `@Public()` in `decorators` when that guard honors `@Public()` and anonymous temporary upload URL issuance is explicitly intended.
