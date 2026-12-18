# Cross-Layer Impact Matrix & Data-Safe Migration Patterns

## 1. Layer-by-Layer Rename Checklist

| Layer                     | Files & Artifacts to Synchronize                                                                                                                                                                                                            |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Domain directory & module | `git mv src/app/<old> src/app/<new>`, `<new>.module.ts` (`<New>Module`), `AppModule` imports, cross-domain `@/app/<new>/.../<file>.js` paths                                                                                                |
| Persistence & Repository  | `entities/<new>.entity.ts`, `repositories/<new>.repository.ts` (`@Repository(NewEntity)`), injected constructor parameter `private readonly newEntityRepository: NewEntityRepository`                                                       |
| Database schema & RLS     | Table name, FK column names, `@Unique` / `@Index` / `@Check` names, `@Entity({ policies })` policy names & SQL expressions, `UserFileModule.forFeature` / `WorkspaceFileModule.forFeature` & `CustomFieldModule.forFeature` owner type rows |
| Authorization (CASL)      | Permission strings (`<new>:read`, `<new>:write`), `buildAbility` subject classes, `@PreAuthorize` / `@GuardAuthorize` / `authorize` calls                                                                                                   |
| GraphQL & Connections     | `@ObjectType()`, `@InputType()`, `@ArgsType()`, `GraphQLEnumOptions`, `connections/<new>.connection-definition.ts` (`snake_case` fields), `schema.gql`                                                                                      |
| Mastra & Background Jobs  | `tools/*.tool.ts`, `agents/*.agent.ts`, `@Queue()` and `@Job()` Redis names, `@Processor()` class names (`nest-boot/queue-processor-name`), `@Cron` scheduler IDs                                                                           |
| Client & i18n             | Route directories, GraphQL documents + `codegen`, `locales/{en,zh}/*.json` keys, Playwright `e2e/*.spec.ts`                                                                                                                                 |

When a rename changes translation keys built at runtime, follow `nest-boot-i18n`. Regenerate the GraphQL enum before checking `extract.preservePatterns`. Move the existing translations to the new keys in each language, then preview extraction to verify the old keys can be removed.

## 2. Data-Preserving Migration Pattern

Never modify historical migration files that have already been applied to shared environments. Create a new incremental migration (`pnpm exec nb database migration create`), inspect the generated `up()` and `down()`, and replace any destructive drop/create pairs with in-place renames:

```ts
import { Migration } from "@mikro-orm/migrations";

export class Migration20261208160000 extends Migration {
  override async up(): Promise<void> {
    // 1. Rename table, columns, indexes, and constraints in place
    this.addSql('alter table "ticket" rename to "issue";');
    this.addSql(
      'alter table "comment" rename column "ticket_id" to "issue_id";',
    );
    this.addSql(
      'alter index "ticket_workspace_id_number_unique" rename to "issue_workspace_id_number_unique";',
    );

    // 2. Update polymorphic owner_type discriminators if registered in UserFileModule / WorkspaceFileModule / CustomFieldModule
    this.addSql(
      `update "file_reference" set "owner_type" = 'issue' where "owner_type" = 'ticket';`,
    );
    this.addSql(
      `update "custom_field_definition" set "owner_type" = 'issue' where "owner_type" = 'ticket';`,
    );

    // 3. Refresh RLS policy names to match new entity metadata
    this.addSql('drop policy if exists "ticket_tenant" on "issue";');
    this.addSql(
      `create policy "issue_tenant" on "issue" as permissive for all to authenticated using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
  }

  override async down(): Promise<void> {
    // Mirror the exact inverse renames for safe rollback
  }
}
```

After editing the migration SQL to preserve data, run `pnpm exec nb database migration up` followed by **`pnpm exec nb database migration check`** against a test PostgreSQL database containing pre-rename rows: `migration check` proves your handwritten `RENAME` statements reach the exact target schema MikroORM expects from your updated entity decorators.
