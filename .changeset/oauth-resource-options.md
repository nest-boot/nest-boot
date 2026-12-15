---
"@nest-boot/auth": minor
---

Replace `oauthProvider.resource` with `oauthProvider.resources`. Use a list of public URLs or `OAuthResourceOptions` objects to configure names, token lifetimes and scopes. Register additional resources with `AuthModule.forFeature({ oauthProvider: { resources } })`. The feature import re-exports the shared auth services. Feature modules can pass a controller path starting with `/` to include the Nest global prefix and its exclusions. The resource list defaults to `[]`. An empty list allows startup and rejects authorization requests with `invalid_target`.

Each request uses the most specific matching resource path for discovery, challenges, audience verification and live workspace consent. Request one resource per grant. A token for the application root cannot authorize a separately registered MCP endpoint.
