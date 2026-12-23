import { Migration } from '@mikro-orm/migrations';

export class Migration20261222121034 extends Migration {
  override name = 'Migration20261222121034';

  override up(): void {
    // Move assignments first to free the issue_label table and its index names.
    this.addSql(
      `alter table "issue_label" rename to "issue_label_assignment";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" rename constraint "issue_label_pkey" to "issue_label_assignment_pkey";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" rename constraint "issue_label_workspace_id_id_unique" to "issue_label_assignment_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" rename constraint "issue_label_workspace_id_foreign" to "issue_label_assignment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" rename constraint "issue_label_issue_id_workspace_id_label_id_unique" to "issue_label_assignment_issue_id_workspace_id_label_id_unique";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" rename constraint "issue_label_workspace_issue_foreign" to "issue_label_assignment_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" rename constraint "issue_label_workspace_label_foreign" to "issue_label_assignment_workspace_label_foreign";`,
    );
    this.addSql(
      `alter index "issue_label_label_id_workspace_id_index" rename to "issue_label_assignment_label_id_workspace_id_index";`,
    );
    this.addSql(
      `alter policy "issue_label_all_policy" on "issue_label_assignment" rename to "issue_label_assignment_all_policy";`,
    );
    this.addSql(
      `alter function "issue_label_set_updated_at_fn"() rename to "issue_label_assignment_set_updated_at_fn";`,
    );

    this.addSql(`alter table "label" rename to "issue_label";`);
    this.addSql(
      `alter table "issue_label" rename constraint "label_pkey" to "issue_label_pkey";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "label_workspace_id_id_unique" to "issue_label_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "label_workspace_id_foreign" to "issue_label_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "label_workspace_id_name_unique" to "issue_label_workspace_id_name_unique";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "label_created_by_id_foreign" to "issue_label_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "label_last_modified_by_id_foreign" to "issue_label_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter policy "label_all_policy" on "issue_label" rename to "issue_label_all_policy";`,
    );
    this.addSql(
      `alter function "label_set_updated_at_fn"() rename to "issue_label_set_updated_at_fn";`,
    );
    this.addSql(
      `alter function "label_set_last_modified_by_fn"() rename to "issue_label_set_last_modified_by_fn";`,
    );
  }

  override down(): void {
    this.addSql(`alter table "issue_label" rename to "label";`);
    this.addSql(
      `alter table "label" rename constraint "issue_label_pkey" to "label_pkey";`,
    );
    this.addSql(
      `alter table "label" rename constraint "issue_label_workspace_id_id_unique" to "label_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "label" rename constraint "issue_label_workspace_id_foreign" to "label_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "label" rename constraint "issue_label_workspace_id_name_unique" to "label_workspace_id_name_unique";`,
    );
    this.addSql(
      `alter table "label" rename constraint "issue_label_created_by_id_foreign" to "label_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "label" rename constraint "issue_label_last_modified_by_id_foreign" to "label_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter policy "issue_label_all_policy" on "label" rename to "label_all_policy";`,
    );
    this.addSql(
      `alter function "issue_label_set_updated_at_fn"() rename to "label_set_updated_at_fn";`,
    );
    this.addSql(
      `alter function "issue_label_set_last_modified_by_fn"() rename to "label_set_last_modified_by_fn";`,
    );

    this.addSql(
      `alter table "issue_label_assignment" rename to "issue_label";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "issue_label_assignment_pkey" to "issue_label_pkey";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "issue_label_assignment_workspace_id_id_unique" to "issue_label_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "issue_label_assignment_workspace_id_foreign" to "issue_label_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "issue_label_assignment_issue_id_workspace_id_label_id_unique" to "issue_label_issue_id_workspace_id_label_id_unique";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "issue_label_assignment_workspace_issue_foreign" to "issue_label_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" rename constraint "issue_label_assignment_workspace_label_foreign" to "issue_label_workspace_label_foreign";`,
    );
    this.addSql(
      `alter index "issue_label_assignment_label_id_workspace_id_index" rename to "issue_label_label_id_workspace_id_index";`,
    );
    this.addSql(
      `alter policy "issue_label_assignment_all_policy" on "issue_label" rename to "issue_label_all_policy";`,
    );
    this.addSql(
      `alter function "issue_label_assignment_set_updated_at_fn"() rename to "issue_label_set_updated_at_fn";`,
    );
  }
}
