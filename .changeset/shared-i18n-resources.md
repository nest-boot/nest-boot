---
"@nest-boot/i18n": minor
---

Require i18next 27 and load JSON asynchronously from `locales/<language>/<namespace>.json` in the application working directory. The default namespace is now `common`, with nested keys and English enabled by default. Set `supportedLngs` in `I18nModule.forRoot()` to enable and preload additional languages. Register custom plugins using `plugins`. The JSON backend and HTTP middleware are included as runtime dependencies.
