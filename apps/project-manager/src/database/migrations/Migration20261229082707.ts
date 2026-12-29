import { Migration } from '@mikro-orm/migrations';

export class Migration20261229082707 extends Migration {
  override name = 'Migration20261229082707';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "workspace_settings" add "default_issue_status_id" uuid null;`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_default_issue_status_foreign" foreign key ("default_issue_status_id", "workspace_id") references "issue_status" ("id", "workspace_id") on update no action on delete no action;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_default_issue_status_foreign";`,
    );

    this.addSql(
      `alter table "workspace_settings" drop column "default_issue_status_id";`,
    );
  }
}
