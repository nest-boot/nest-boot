import { Migration } from '@mikro-orm/migrations';

export class Migration20261227134146 extends Migration {
  override name = 'Migration20261227134146';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "project_label" add "is_group" boolean not null default false, add "retired_at" timestamptz(3) null, add "retired_by_id" uuid null, add "group_type" text null, add "parent_id" uuid null;`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_retired_by_id_foreign" foreign key ("retired_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_workspace_parent_foreign" foreign key ("parent_id", "workspace_id") references "project_label" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_group_shape" check ((is_group and parent_id is null and group_type is not null) or (not is_group and group_type is null));`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_group_type_check" check ("group_type" in ('SINGLE_SELECT', 'MULTI_SELECT'));`,
    );

    this.addSql(
      `alter table "issue_label" add "is_group" boolean not null default false, add "retired_at" timestamptz(3) null, add "retired_by_id" uuid null, add "group_type" text null, add "parent_id" uuid null;`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_retired_by_id_foreign" foreign key ("retired_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_workspace_parent_foreign" foreign key ("parent_id", "workspace_id") references "issue_label" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_group_shape" check ((is_group and parent_id is null and group_type is not null) or (not is_group and group_type is null));`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_group_type_check" check ("group_type" in ('SINGLE_SELECT', 'MULTI_SELECT'));`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_retired_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_workspace_parent_foreign";`,
    );

    this.addSql(
      `alter table "project_label" drop constraint "project_label_retired_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_workspace_parent_foreign";`,
    );

    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_group_shape";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_group_type_check";`,
    );
    this.addSql(
      `alter table "issue_label" drop column "is_group", drop column "retired_at", drop column "retired_by_id", drop column "group_type", drop column "parent_id";`,
    );

    this.addSql(
      `alter table "project_label" drop constraint "project_label_group_shape";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_group_type_check";`,
    );
    this.addSql(
      `alter table "project_label" drop column "is_group", drop column "retired_at", drop column "retired_by_id", drop column "group_type", drop column "parent_id";`,
    );
  }
}
