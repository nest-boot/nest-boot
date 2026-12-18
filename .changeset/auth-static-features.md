---
"@nest-boot/auth": minor
---

Declare Auth capabilities and authorization catalogs under the top-level `features` option in both `forRoot()` and `forRootAsync()`. Register `AuthModule.forRoot()` once even when a GraphQL application uses default Auth settings. A static import alone no longer contributes the default enums. Auth registers database models and GraphQL enums synchronously before the runtime options factory runs.

User identity is always enabled and has no switch. Replace boolean switches with `{ enabled: true }` and enable API keys independently under `features.apiKey.user`, `features.apiKey.workspace` and `features.apiKey.system`. Move role definitions, permissions and role defaults into `features.user` and `features.workspace`, and OAuth grant limits into `features.oauthProvider`. Keep URLs, secrets, lifecycle hooks and `buildAbility` in runtime options.
