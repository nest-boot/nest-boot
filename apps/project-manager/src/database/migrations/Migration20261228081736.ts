import { Migration } from '@mikro-orm/migrations';

export class Migration20261228081736 extends Migration {
  override name = 'Migration20261228081736';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "issue_status" add "searchable_name" tsvector null;`,
    );
    this.addSql(
      `create index "issue_status_searchable_name_index" on "public"."issue_status" using gin("searchable_name");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "issue_status_searchable_name_index";`);
    this.addSql(`alter table "issue_status" drop column "searchable_name";`);
  }
}
