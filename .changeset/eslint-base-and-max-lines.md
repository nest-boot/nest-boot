---
"@nest-boot/eslint": minor
---

Split the standalone `@nest-boot/eslint/base` preset from plugin-only `nestBoot.configs.recommended` (removing `@nest-boot/eslint/recommended`), enforce `max-lines` (`500` for general files and `1000` for tests and `test/**` fixtures with `skipBlankLines` and `skipComments`), allow unexported file-private top-level helper functions outside module files in `app` and `library` presets, and allow single-segment `kebab-case` topic-suffixed co-located test splits (`foo.<topic>.spec.*` and `foo.<topic>.spec-d.*`).
