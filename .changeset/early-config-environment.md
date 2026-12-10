---
"@nest-boot/config": patch
---

Start environment loading when ConfigModule.forRoot() is called so conditional module imports can await ConfigModule.envVariablesLoaded before Nest creates providers.
