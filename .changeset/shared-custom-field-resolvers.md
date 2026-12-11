---
"@nest-boot/custom-field": minor
---

Share the GraphQL definition and `HasCustomFields` resolvers through `CustomFieldModule`. Each `forFeature([Owner])` call only registers owners and re-exports the shared module.

Applications importing `CustomFieldModule` must register at least one owner across the application. Declare `implements: () => [HasCustomFields]` on owner object types to expose their field values.

Replace TypeScript imports of `WithCustomFields` with `HasCustomFields`. The GraphQL interface name and existing fragments stay unchanged.
