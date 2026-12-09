---
"@nest-boot/mastra": minor
---

Default `MastraModule` `idGenerator` to `() => uuidv7()` when omitted, while preserving explicit `idGenerator` overrides via `MastraModule.forRoot` / `forRootAsync`.
