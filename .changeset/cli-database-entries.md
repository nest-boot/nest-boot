---
"@nest-boot/database": minor
"@nest-boot/tanstack-start": minor
"@nest-boot/command": patch
---

Register entities through repository providers or feature modules. Default entity and migration directory scans are removed.

Built-in Seeder support, the `nb database seeder` commands and both `fresh --seed` options are removed.

The Vite plugin builds `src/cli.ts` without creating a separate database directory. Import the generated migration index in the CLI entry. The command runner no longer installs a process-wide MikroORM import hook.
