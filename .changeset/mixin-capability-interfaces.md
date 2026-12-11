---
"@nest-boot/auth": minor
"@nest-boot/database": minor
"@nest-boot/file": patch
---

Rename entity capability interfaces to `HasUser`, `HasWorkspace`, `HasWorkspaceMember`, `HasPosition`, and `HasSoftDelete`. Replace the corresponding `With` imports with `Has` imports. File reference owners use the renamed interfaces with the same scope and nullability requirements.

Mixin functions, generated class names, and composed types such as `WithLoadBy` keep their existing names.
