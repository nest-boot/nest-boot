---
"@nest-boot/auth": minor
---

Enable `features.workspace` and `features.oauthProvider` to issue permission-limited access tokens with workspace consent and CIMD. Configure `oauthProvider.allowedPermissions`. The resource defaults to `APP_URL` without the Nest global prefix and falls back to the auth origin. The consent page defaults to `/oauth/consent` on `APP_URL` or the auth origin. Both URLs can be overridden. Auth middleware resolves the verified workspace member for REST, GraphQL and MCP requests. Existing authorization checks apply the delegated permissions. Session-only operations still require a login session.

Authorization requests must include the configured `resource`. Missing values return `invalid_target`. An expired `max_age` requires a new sign-in. Consent pages can query `oauthScopes { scope value }` to pair generated `OAuthScope` enum members with the exact scope strings accepted by the provider.

The Better Auth OAuth Provider uses the application’s `@nest-boot/jwt` key store. Register `JwtModule.forRoot()` once in the root module and exclude `/.well-known/{*path}` from any global prefix. OAuth discovery uses the `path` registered by `JwtModule` (default `/.well-known/jwks.json`) at the issuer origin without adding the Nest global prefix. Verification reads the keys in process. OAuth entities follow the configured MikroORM naming strategy. Generate and apply a migration for the OAuth tables and their foreign keys, including `jwk` if missing. Deleting a user cascades to their OAuth records. Deleting a session clears the session reference on access and refresh tokens.
