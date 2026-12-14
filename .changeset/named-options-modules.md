---
"@nest-boot/common": patch
"@nest-boot/auth": patch
---

Name generated options modules after the registering module in the Nest module graph, such as `LoggerOptionsModule`. Combine Auth runtime settings and feature flags in the generated `AuthOptionsModule`, saving one module per Auth root registration.
