---
"@nest-boot/temporary-directory": minor
---

Add a `prefix` option for request directory names, defaulting to `nest-boot-`. Export `FilenamePrefix<Value>` to check literal prefixes at compile time and validate configured values at startup. The first valid `create()` call allocates a unique root directly under the system temporary directory. Concurrent calls share the root, and it is removed when the request ends.
