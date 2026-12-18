---
"@nest-boot/config": minor
"@nest-boot/graphql": minor
---

Enable `ConfigService.isDebug` only when `DEBUG` parses as true. It defaults to false even outside production. GraphQL uses `!configService.isProduction` for its `debug`, `graphiql` and `introspection` defaults. Applications that used `DEBUG` to change those defaults should set the corresponding module options explicitly.
