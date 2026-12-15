---
"@nest-boot/auth": minor
---

Enable `features.workspace` and `features.oauthProvider` to issue permission-limited access tokens with workspace consent and CIMD. Configure `oauthProvider.resource`, `oauthProvider.consentPage` and `oauthProvider.allowedPermissions`. Auth middleware resolves the verified workspace member for REST, GraphQL and MCP requests. Existing authorization checks apply the delegated permissions. Session-only operations still require a login session.

The Better Auth OAuth Provider uses the application’s `@nest-boot/jwt` key store. Register `JwtModule.forRoot()` once in the root module and exclude `GET /.well-known/jwks.json` from any global prefix. This is the only public key endpoint advertised by OAuth discovery. Verification reads the keys in process. OAuth entities follow the configured MikroORM naming strategy. Generate and apply a migration for the OAuth tables and their foreign keys, including `jwk` if missing. Deleting a user cascades to their OAuth records. Deleting a session clears the session reference on access and refresh tokens.
