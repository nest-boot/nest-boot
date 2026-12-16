---
"@nest-boot/database": minor
"@nest-boot/command": minor
---

Pass an array of Nest modules to `CommandFactory.run()` to include CLI-only features alongside the application module.

Register ordered MikroORM migration classes with `DatabaseModule.forFeature({ migrations })` in the CLI. Replace the old `migrationsList` option on root and feature registrations with this single entry point.

`nb database migration create` now accepts only `--initial` and `--dump`. Remove `--name`, `--path` and `--blank` from existing scripts.

When `nb database migration init` or `create` writes a TypeScript migration, it rebuilds a statically imported `migrations` array in filename order. Commit the generated `index.ts` alongside the migrations and rebuild the CLI.
