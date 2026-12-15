---
"@nest-boot/auth": minor
---

**Breaking change in v8 for apps without a Nest global prefix.** Auth now defaults to `/api/auth`. Set `basePath: "/auth"` to keep the previous mount or update your clients, provider callbacks and any full authentication URL containing the old path. With a global prefix, the default remains `/auth` relative to that prefix.

OAuth challenges for the site-root resource move from `/` to `/api` in unprefixed apps. Keep the site origin as the resource identifier. Clients requesting a challenge should use `/api`. Resources with their own paths continue to issue challenges at those paths.
