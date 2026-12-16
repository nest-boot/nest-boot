# Installation, Configuration & `nb database` CLI

## Dependencies

Install `@nest-boot/database`, MikroORM `^7.2.13` peers, and either `@mikro-orm/postgresql` or `@mikro-orm/pglite`. The `nb database` commands run through `AppModule` without `@mikro-orm/cli`. Declare `@mikro-orm/migrations` and `@mikro-orm/seeder` directly in the application when importing them from migrations and seeders.

```bash
pnpm add @nest-boot/database @nest-boot/command @nest-boot/config @nest-boot/graphql \
  @nest-boot/middleware @nest-boot/request-context \
  @mikro-orm/core @mikro-orm/decorators @mikro-orm/nestjs \
  @mikro-orm/sql @mikro-orm/postgresql graphql
```

## Module Registration

Register `DatabaseModule.forRoot()` (or `DatabaseModule.forRoot(options)` / `forRootAsync(options)`) once in `AppModule`, and import `DatabaseModule` and register repositories in `providers` in feature modules (never call `.forRoot()` / `.forRootAsync()` in feature modules).

`DatabaseModule` reads `DATABASE_URL` via `ConfigService` by default:

- **PostgreSQL**: `DATABASE_URL=postgres://user:pass@localhost:5432/app` (supports `sslmode=disable|require|verify-ca|verify-full`, `sslrootcert`, `sslcert`, `sslkey`).
- **PGlite**: `DATABASE_URL=file:///absolute/path/to/db` or `DATABASE_URL=memory://`.

Set scalar types, nullable columns and relation targets explicitly. The default provider reads decorator metadata directly. Use `eslint --fix` to align supported decorators and enable `ref: true` on to-one relations typed as `Ref<T>`.

Built-in defaults include `dataloader: DataloaderType.ALL`, `entityRepository: EntityRepository`, `findOneOrFailHandler` throwing NestJS `NotFoundException`, `timezone: "UTC"`, `metadataProvider: MetadataProvider`, `metadataCache: { enabled: false }` (required when using RLS `policies` callbacks), `autoLoadEntities: true`, and `healthCheck: true`.

When customizing root options asynchronously (for example, configuring RLS `session` callbacks), pass `driver` at the top level of `forRootAsync`:

```ts
import { Module } from "@nestjs/common";
import { PostgreSqlDriver } from "@mikro-orm/postgresql";
import { DatabaseModule } from "@nest-boot/database";
import { createSessionContext } from "@/app/common/utils/create-session-context.util.js";

@Module({
  imports: [
    DatabaseModule.forRootAsync({
      driver: PostgreSqlDriver,
      useFactory: () => ({
        entities: [],
        session: createSessionContext,
      }),
    }),
  ],
})
export class AppModule {}
```

## `nb database` CLI Commands

Ensure `src/cli.ts` runs `await CommandFactory.run(AppModule)`. Execute commands via `pnpm exec nb` (space-separated subcommands):

| Command                                   | Purpose                                                                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `nb database create`                      | Create the target database if it does not exist (`orm.schema.ensureDatabase()`).                                                         |
| `nb database migration init`              | Generate `Migration00000000000000` creating `anonymous` and `authenticated` roles and default privileges for RLS.                        |
| `nb database migration create`            | Diff entity/policy metadata against `.snapshot-*.json` and generate a timestamped migration (`-b/--blank`, `-i/--initial`, `-n/--name`). |
| `nb database migration up`                | Apply pending migrations (`-t/--to`, `-f/--from`, `-o/--only`).                                                                          |
| `nb database migration down`              | Revert the latest migration (`--to 0` reverts all).                                                                                      |
| `nb database migration check`             | Exit `1` if entity metadata has unmigrated drift, `0` if up to date (run in CI).                                                         |
| `nb database migration list` / `pending`  | Inspect applied or pending migrations.                                                                                                   |
| `nb database migration fresh`             | Drop schema, re-run all migrations, and optionally `--seed <Seeder>`.                                                                    |
| `nb database schema create\|update\|drop` | Preview DDL by default; pass `-r/--run` to execute (for disposable test harnesses only).                                                 |
| `nb database schema fresh --run`          | Recreate schema directly from metadata (`--seed <Seeder>`).                                                                              |
| `nb database seeder create <Name>`        | Scaffold `src/database/seeders/<Name>Seeder.ts`.                                                                                         |
| `nb database seeder run`                  | Run `DatabaseSeeder` or `-c/--class <Seeder>`.                                                                                           |
