---
"@nest-boot/auth": minor
---

**Breaking change in v8.** Better Auth now uses an absolute `basePath` that defaults to `/api/auth`, independently of Nest's global prefix and its exclusions. To keep a previous mount such as `/auth` or `/v1/auth`, set that full path explicitly. Otherwise update clients, provider callbacks and any full authentication URL containing the old path. Use absolute paths in `middleware.includeRoutes` and `middleware.excludeRoutes` as well.

Workspace OAuth starts with an empty resource list. To keep using the site origin as an audience, register it explicitly with `oauthProvider.resources` (for example, `[new URL(appUrl).origin]`). Feature modules can still register resources independently.

OAuth challenges for an explicitly registered site-root resource move from `/` to `/api` in unprefixed apps. Clients requesting a challenge should use `/api`. Resources with their own paths continue to issue challenges at those paths.
