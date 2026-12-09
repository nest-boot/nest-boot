import { Migration } from '@mikro-orm/migrations';

export class Migration20261209072954 extends Migration {
  override name = 'Migration20261209072954';

  override up(): void {
    this.addSql('alter table "workflow_state" rename to "issue_status";');
    this.addSql('alter table "issue" rename column "state_id" to "status_id";');
    this.addSql(
      'alter table "issue" rename constraint "issue_workspace_state_foreign" to "issue_workspace_status_foreign";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "workflow_state_pkey" to "issue_status_pkey";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "workflow_state_workspace_id_id_unique" to "issue_status_workspace_id_id_unique";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "workflow_state_workspace_id_foreign" to "issue_status_workspace_id_foreign";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "workflow_state_position_check" to "issue_status_position_check";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "workflow_state_type_check" to "issue_status_type_check";',
    );
    this.addSql(
      'alter function "workflow_state_set_updated_at_fn"() rename to "issue_status_set_updated_at_fn";',
    );
    this.addSql(
      'alter function "workflow_state_set_workspace_fn"() rename to "issue_status_set_workspace_fn";',
    );
    this.addSql(
      'alter policy "workflow_state_all_policy" on "issue_status" rename to "issue_status_all_policy";',
    );
  }

  override down(): void {
    this.addSql(
      'alter policy "issue_status_all_policy" on "issue_status" rename to "workflow_state_all_policy";',
    );
    this.addSql(
      'alter function "issue_status_set_workspace_fn"() rename to "workflow_state_set_workspace_fn";',
    );
    this.addSql(
      'alter function "issue_status_set_updated_at_fn"() rename to "workflow_state_set_updated_at_fn";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "issue_status_type_check" to "workflow_state_type_check";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "issue_status_position_check" to "workflow_state_position_check";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "issue_status_workspace_id_foreign" to "workflow_state_workspace_id_foreign";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "issue_status_workspace_id_id_unique" to "workflow_state_workspace_id_id_unique";',
    );
    this.addSql(
      'alter table "issue_status" rename constraint "issue_status_pkey" to "workflow_state_pkey";',
    );
    this.addSql(
      'alter table "issue" rename constraint "issue_workspace_status_foreign" to "issue_workspace_state_foreign";',
    );
    this.addSql('alter table "issue" rename column "status_id" to "state_id";');
    this.addSql('alter table "issue_status" rename to "workflow_state";');
  }
}
