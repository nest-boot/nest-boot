---
"@nest-boot/graphql": minor
"@nest-boot/job-history": patch
---

Use `createDynamicResolver(BaseResolver, decorators)` to apply class decorators during resolver registration. It returns the base resolver when the decorators array is empty and rejects class replacements.
