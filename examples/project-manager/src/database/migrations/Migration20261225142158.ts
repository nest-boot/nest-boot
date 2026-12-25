import { Migration } from '@mikro-orm/migrations';

export class Migration20261225142158 extends Migration {
  override name = 'Migration20261225142158';

  override up(): void | Promise<void> {
    this.addSql(
      `alter table "custom_field_definition" drop constraint "custom_field_definition_type_check";`,
    );
    this.addSql(`update "custom_field_definition" set "type" = upper("type");`);
    this.addSql(
      `alter table "custom_field_definition" add constraint "custom_field_definition_type_check" check ("type" in ('TEXT', 'TEXT_LIST', 'TEXTAREA', 'INTEGER', 'INTEGER_LIST', 'DECIMAL', 'DECIMAL_LIST', 'BOOLEAN', 'DATE', 'DATE_LIST', 'DATETIME', 'DATETIME_LIST', 'URL', 'URL_LIST', 'MONEY', 'JSON'));`,
    );

    this.addSql(`drop policy "file_update_active_only" on "file";`);

    this.addSql(
      `drop policy "attachment_ready_file" on "project_description_files";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "project_comment_body_files";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "project_attachments";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "issue_description_files";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "issue_comment_body_files";`,
    );

    this.addSql(`drop policy "attachment_ready_file" on "issue_attachments";`);

    this.addSql(`drop index "workspace_invitation_email_workspace_id_unique";`);
    this.addSql(
      `alter table "workspace_invitation" drop constraint "workspace_invitation_status_check";`,
    );
    this.addSql(
      `update "workspace_invitation" set "status" = upper("status");`,
    );
    this.addSql(
      `alter table "workspace_invitation" alter column "status" set default 'PENDING';`,
    );
    this.addSql(
      `create unique index "workspace_invitation_email_workspace_id_unique" on "workspace_invitation" ("email", "workspace_id") where "status" = 'PENDING';`,
    );
    this.addSql(
      `alter table "workspace_invitation" add constraint "workspace_invitation_status_check" check ("status" in ('ACCEPTED', 'CANCELED', 'PENDING', 'REJECTED'));`,
    );

    this.addSql(`drop index "file_id_index";`);
    this.addSql(`alter table "file" drop constraint "file_status_check";`);
    this.addSql(`update "file" set "status" = upper("status");`);
    this.addSql(
      `alter table "file" alter column "status" set default 'PENDING';`,
    );
    this.addSql(
      `create index "file_id_index" on "file" ("id") where ("workspace_id" is null or "status" != 'READY');`,
    );
    this.addSql(
      `alter table "file" add constraint "file_status_check" check ("status" in ('PENDING', 'PROCESSING', 'FAILED', 'READY', 'DELETING'));`,
    );
    this.addSql(
      `create policy "file_update_active_only" on "file" as restrictive for update to "authenticated" using ("status" <> 'DELETING') with check (true);`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "project_description_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_description_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "project_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_comment_body_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "project_attachments" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_attachments"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "issue_description_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_description_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "issue_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_comment_body_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "issue_attachments" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_attachments"."file_id" and asset."status" = 'READY' for share of asset));`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "custom_field_definition" drop constraint "custom_field_definition_type_check";`,
    );
    this.addSql(`update "custom_field_definition" set "type" = lower("type");`);
    this.addSql(
      `alter table "custom_field_definition" add constraint "custom_field_definition_type_check" check ("type" in ('text', 'text_list', 'textarea', 'integer', 'integer_list', 'decimal', 'decimal_list', 'boolean', 'date', 'date_list', 'datetime', 'datetime_list', 'url', 'url_list', 'money', 'json'));`,
    );

    this.addSql(`drop policy "file_update_active_only" on "file";`);

    this.addSql(`drop policy "attachment_ready_file" on "issue_attachments";`);

    this.addSql(
      `drop policy "attachment_ready_file" on "issue_comment_body_files";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "issue_description_files";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "project_attachments";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "project_comment_body_files";`,
    );

    this.addSql(
      `drop policy "attachment_ready_file" on "project_description_files";`,
    );

    this.addSql(`drop index "file_id_index";`);
    this.addSql(`alter table "file" drop constraint "file_status_check";`);
    this.addSql(`update "file" set "status" = lower("status");`);
    this.addSql(
      `alter table "file" alter column "status" set default 'pending';`,
    );
    this.addSql(
      `create index "file_id_index" on "file" ("id") where ("workspace_id" is null or "status" != 'ready');`,
    );
    this.addSql(
      `alter table "file" add constraint "file_status_check" check ("status" in ('pending', 'processing', 'failed', 'ready', 'deleting'));`,
    );
    this.addSql(
      `create policy "file_update_active_only" on "file" as restrictive for update to "authenticated" using ("status" <> 'deleting') with check (true);`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "issue_attachments" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_attachments"."file_id" and asset."status" = 'ready' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "issue_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_comment_body_files"."file_id" and asset."status" = 'ready' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "issue_description_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_description_files"."file_id" and asset."status" = 'ready' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "project_attachments" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_attachments"."file_id" and asset."status" = 'ready' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "project_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_comment_body_files"."file_id" and asset."status" = 'ready' for share of asset));`,
    );

    this.addSql(
      `create policy "attachment_ready_file" on "project_description_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_description_files"."file_id" and asset."status" = 'ready' for share of asset));`,
    );

    this.addSql(`drop index "workspace_invitation_email_workspace_id_unique";`);
    this.addSql(
      `alter table "workspace_invitation" drop constraint "workspace_invitation_status_check";`,
    );
    this.addSql(
      `update "workspace_invitation" set "status" = lower("status");`,
    );
    this.addSql(
      `alter table "workspace_invitation" alter column "status" set default 'pending';`,
    );
    this.addSql(
      `create unique index "workspace_invitation_email_workspace_id_unique" on "workspace_invitation" ("email", "workspace_id") where "status" = 'pending';`,
    );
    this.addSql(
      `alter table "workspace_invitation" add constraint "workspace_invitation_status_check" check ("status" in ('accepted', 'canceled', 'pending', 'rejected'));`,
    );
  }
}
