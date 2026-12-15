# @nest-boot/jwt

Registers a database-backed JWT signer and a public JWKS controller. `JwtModule`
imports `ConfigModule`, `CryptModule`, and `DatabaseModule` internally and
contributes its `Jwk` entity automatically; provide database/crypt configuration
and a migration for the `jwk` table. Call `JwtModule.forRoot()` (or
`JwtModule.forRootAsync(...)`) in `AppModule` to configure JWT signing and mount
the public JWKS controller, and import `JwtModule` in any feature module that
injects `JwtService`:

```ts
import { DatabaseModule } from "@nest-boot/database";
import { JwtModule } from "@nest-boot/jwt";
import { Module } from "@nestjs/common";

@Module({
  imports: [
    DatabaseModule.forRoot({ driver: PostgreSqlDriver }),
    JwtModule.forRoot(),
  ],
})
export class AppModule {}
```

Pass `path` and `decorators` at the top level of either registration method.
Issuer, algorithm, rotation interval, and grace period support async factories.

```ts
JwtModule.forRoot({
  path: "/keys/jwks.json",
  decorators: [Public()],
  alg: "ES256",
});
```

The issuer defaults to `APP_URL`. Set `issuer` to override this value. Signing private keys are transparently encrypted at rest via `@EncryptedProperty({ context: "jwt", lazy: true, hidden: true })` using
`CryptModule` (`CRYPT_SECRET` or `APP_SECRET`). Every application instance must share the same issuer and
`CryptModule` secret.

Inject `JwtService` to sign and verify tokens. A signing request creates a key
when no active key exists for the selected algorithm. JWKS reads publish public keys within their signing
or grace period. An empty key table returns an empty key set. Signing defaults
to Ed25519, with 30 days each for the rotation interval and the grace period.

Set `alg` on the module or `signingAlgorithm` on a single `sign()` call to select
`Ed25519`, `EdDSA`, `ES256`, `ES512`, `PS256` or `RS256`. A `signingKeyId` pins
an active key. Signing fails if that key is missing, expired or incompatible with
an explicit algorithm. For complete claims from a trusted issuer, call
`sign(payload, { type: "at+jwt", preserveClaims: true })`.

Keep the JWKS route outside the global prefix when using the default well-known
path. Reuse the same path in `JwtModule.forRoot({ path })` and the global prefix exclusions.
`decorators` defaults to `[Public()]` from `@nest-boot/common` so global
authentication guards allow access automatically; pass additional class decorators
(for example `[Public(), SkipThrottle()]` or `UseGuards(...)` / `UseInterceptors(...)`)
when needed.

The `jwk` table inherits the application's default database table privileges.
