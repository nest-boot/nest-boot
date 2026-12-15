---
"@nest-boot/auth": minor
---

Set `oauthProvider.challengePath` to serve OAuth challenges on a Nest route such as `/mcp` while keeping `APP_URL` as the token audience. Nest applies the global prefix to the route. Omitting the option keeps the existing challenge location.
