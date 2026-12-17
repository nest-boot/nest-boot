---
"@nest-boot/i18n": minor
---

Require i18next 27 and load JSON from `locales/<language>/<namespace>.json` in the application working directory. Replace raw i18next initialization options with `languages`, `namespaces`, `defaultNamespace` and `fallbackLanguage`. The first language and namespace are used by default. With no configuration, the module loads `locales/en/common.json`. The JSON backend and HTTP middleware are included as runtime dependencies.
