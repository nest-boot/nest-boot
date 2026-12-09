---
"@nest-boot/database": minor
"@nest-boot/eslint": minor
---

Remove `subscribers` from `DatabaseModuleOptions` (rejecting runtime `subscribers` options in `resolveDatabaseOptions`) in favor of `@Injectable()` `EventSubscriber` providers that register themselves via `em.getEventManager().registerSubscriber(this)` inside their owning domain module, and add `subscribers/*.subscriber.ts` role and layer-boundary checks to `@nest-boot/eslint/app`.
