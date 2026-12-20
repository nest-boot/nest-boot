---
"@nest-boot/vite": minor
"@nest-boot/tanstack-start": minor
---

Run Nest APIs with Vite using `nestBoot()` from `@nest-boot/vite`. The plugin reloads Nest during development and builds the production server and optional CLI.

Full-stack apps must move the `nestBoot` import to `@nest-boot/vite` and use `plugins: [nestBoot(), tanstackStart(), react()]`. Import `tanstackStart` from `@nest-boot/tanstack-start` and move all options except the Nest `entry` to that plugin. Existing full-stack output paths stay the same.
