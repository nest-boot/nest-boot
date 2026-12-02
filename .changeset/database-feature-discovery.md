---
"@nest-boot/database": minor
---

Allow `DatabaseModule.forFeatureAsync` factories to return entities with a MikroORM `discovery.afterDiscovered` hook. Feature hooks run after entity metadata is available and before the application's hook. Existing factories can continue returning entity arrays.
