---
"@nest-boot/eslint": minor
---

Enforce library source layouts for published types, GraphQL DTOs, enums and Nest providers, and keep standalone helper functions out of module declarations. Place library modules and their optional matching module definitions at the source root.

Require schema implementations and their colocated tests to follow the `schemas/*.schema.ts` layout in both the library and app presets.

Check that library module definitions build their root registration with Nest’s `ConfigurableModuleBuilder` and root overrides delegate to that generated class. Keep independent constants in a separate `*.constants.ts` file.
