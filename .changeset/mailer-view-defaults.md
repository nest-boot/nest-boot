---
"@nest-boot/mailer": minor
"@nest-boot/view": minor
---

`MailerModule.forRoot()` now reads configured SMTP settings even when called without arguments. When `ConfigService.isTesting` is true and no transport is configured, mail is returned as JSON without connecting to SMTP. Explicit transport options and SMTP settings take precedence.

Cache parsed Liquid templates in production by default. Set `cache: false` to disable caching.
