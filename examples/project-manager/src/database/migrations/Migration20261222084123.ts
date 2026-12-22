import { Migration } from '@mikro-orm/migrations';

export class Migration20261222084123 extends Migration {
  override name = 'Migration20261222084123';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "issue" add "triage_snoozed_until" timestamptz(3) null;`,
    );
    this.addSql(
      `create index "issue_workspace_id_status_id_triage_snoozed_until_index" on "issue" ("workspace_id", "status_id", "triage_snoozed_until");`,
    );

    this.addSql(
      `alter table "issue_history" add "triage_snoozed_until" timestamptz(3) null;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `drop index "issue_workspace_id_status_id_triage_snoozed_until_index";`,
    );
    this.addSql(`alter table "issue" drop column "triage_snoozed_until";`);

    this.addSql(
      `alter table "issue_history" drop column "triage_snoozed_until";`,
    );
  }
}
