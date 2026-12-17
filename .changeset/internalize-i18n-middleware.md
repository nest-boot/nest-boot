---
"@nest-boot/i18n": minor
---

Stop exporting internal `I18nMiddleware` from `@nest-boot/i18n` so the public type declarations no longer reference `express` types. `I18nCoreModule` continues to register request language detection automatically through `MiddlewareManager`.
