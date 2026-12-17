---
"@nest-boot/i18n": minor
---

Require i18next 27 as a peer dependency. Register i18next plugins through `I18nModule.forRoot({ plugins })`. Applications that relied on automatic filesystem loading must now supply a backend plugin or inline `resources`. HTTP language detection is included as a runtime dependency.
