---
"@nest-boot/database": minor
---

Use MikroORM's native `MetadataProvider` by default. Bundled entities no longer require TypeScript sources or declaration files. Specify column types, nullability and relation targets explicitly. Applications that rely on source inference can install `@mikro-orm/reflection` and pass `metadataProvider: TsMorphMetadataProvider` to `DatabaseModule.forRoot()`.
