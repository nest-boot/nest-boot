import { Migration } from '@mikro-orm/migrations';

export class Migration20261226121541 extends Migration {
  override name = 'Migration20261226121541';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "issue_relation" add "attachment_transfers" jsonb null;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "issue_relation" drop column "attachment_transfers";`,
    );
  }
}
