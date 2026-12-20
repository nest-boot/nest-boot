import { Migration } from '@mikro-orm/migrations';

export class Migration20261220063346 extends Migration {
  override name = 'Migration20261220063346';

  override up(): void | Promise<void> {
    this.addSql(
      `drop policy "oauth_client_assertion_all_policy" on "oauth_client_assertion";`,
    );

    this.addSql(`drop policy "user_delete_policy" on "user";`);
    this.addSql(`drop policy "user_select_policy" on "user";`);
    this.addSql(`drop policy "user_update_policy" on "user";`);

    this.addSql(`drop policy "session_select_policy" on "session";`);

    this.addSql(
      `drop policy "oauth_refresh_token_all_policy" on "oauth_refresh_token";`,
    );

    this.addSql(
      `drop policy "oauth_access_token_all_policy" on "oauth_access_token";`,
    );

    this.addSql(`drop policy "account_select_policy" on "account";`);

    this.addSql(`drop policy "verification_all_policy" on "verification";`);

    this.addSql(`drop policy "project_status_all_policy" on "project_status";`);

    this.addSql(`drop policy "issue_status_all_policy" on "issue_status";`);

    this.addSql(
      `drop policy "custom_field_definition_all_policy" on "custom_field_definition";`,
    );

    this.addSql(
      `drop policy "workspace_invitation_all_policy" on "workspace_invitation";`,
    );
    this.addSql(
      `drop policy "workspace_invitation_recipient_select_policy" on "workspace_invitation";`,
    );

    this.addSql(`drop policy "file_all_policy" on "file";`);
    this.addSql(`drop policy "file_delete_worker_only" on "file";`);
    this.addSql(`drop policy "file_update_active_only" on "file";`);

    this.addSql(`drop policy "api_key_all_policy" on "api_key";`);

    this.addSql(
      `alter table "jwk" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );

    this.addSql(
      `alter table "oauth_client_assertion" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "oauth_client_assertion_all_policy" on "oauth_client_assertion" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "user" alter column "ban_expires_at" type timestamptz(3) using ("ban_expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "user_delete_policy" on "user" for delete to "authenticated" using (true);`,
    );
    this.addSql(
      `create policy "user_select_policy" on "user" for select to "authenticated" using (true);`,
    );
    this.addSql(
      `create policy "user_update_policy" on "user" for update to "authenticated" using (true) with check (true);`,
    );

    this.addSql(
      `alter table "session" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "session_select_policy" on "session" for select to "authenticated" using (true);`,
    );

    this.addSql(
      `alter table "oauth_refresh_token" alter column "auth_time" type timestamptz(3) using ("auth_time"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "revoked" type timestamptz(3) using ("revoked"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "rotated_at" type timestamptz(3) using ("rotated_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "rotation_replay_expires_at" type timestamptz(3) using ("rotation_replay_expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "oauth_refresh_token_all_policy" on "oauth_refresh_token" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_access_token" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "oauth_access_token" alter column "revoked" type timestamptz(3) using ("revoked"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "oauth_access_token_all_policy" on "oauth_access_token" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "account" alter column "access_token_expires_at" type timestamptz(3) using ("access_token_expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "account" alter column "refresh_token_expires_at" type timestamptz(3) using ("refresh_token_expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "account_select_policy" on "account" for select to "authenticated" using ("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "verification" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "verification_all_policy" on "verification" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "project_status" alter column "archived_at" type timestamptz(3) using ("archived_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "project_status_all_policy" on "project_status" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_status" alter column "archived_at" type timestamptz(3) using ("archived_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "issue_status_all_policy" on "issue_status" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "custom_field_definition" alter column "deleted_at" type timestamptz(3) using ("deleted_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "custom_field_definition_all_policy" on "custom_field_definition" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "workspace_invitation" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "workspace_invitation_all_policy" on "workspace_invitation" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "workspace_invitation_recipient_select_policy" on "workspace_invitation" for select to "authenticated" using ("email" = (select lower("recipient"."email") from "user" as "recipient" where "recipient"."id" = nullif(current_setting('app.auth.user.id', true), '')::uuid));`,
    );

    this.addSql(
      `alter table "file" alter column "last_modified_at" type timestamptz(3) using ("last_modified_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "file_all_policy" on "file" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "file_delete_worker_only" on "file" as restrictive for delete to "authenticated" using (false);`,
    );
    this.addSql(
      `create policy "file_update_active_only" on "file" as restrictive for update to "authenticated" using ("status" <> 'deleting') with check (true);`,
    );

    this.addSql(
      `alter table "api_key" alter column "expires_at" type timestamptz(3) using ("expires_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "api_key" alter column "last_modified_at" type timestamptz(3) using ("last_modified_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "api_key" alter column "last_used_at" type timestamptz(3) using ("last_used_at"::timestamptz(3));`,
    );
    this.addSql(
      `alter table "api_key" alter column "revoked_at" type timestamptz(3) using ("revoked_at"::timestamptz(3));`,
    );
    this.addSql(
      `create policy "api_key_all_policy" on "api_key" to "authenticated" using ((("owner_type" = 'user' AND "owner_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid) OR ("owner_type" = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = "owner_id" AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid)))) with check ((("owner_type" = 'user' AND "owner_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid) OR ("owner_type" = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = "owner_id" AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid))));`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop policy "account_select_policy" on "account";`);

    this.addSql(`drop policy "api_key_all_policy" on "api_key";`);

    this.addSql(
      `drop policy "custom_field_definition_all_policy" on "custom_field_definition";`,
    );

    this.addSql(`drop policy "file_all_policy" on "file";`);
    this.addSql(`drop policy "file_update_active_only" on "file";`);
    this.addSql(`drop policy "file_delete_worker_only" on "file";`);

    this.addSql(`drop policy "issue_status_all_policy" on "issue_status";`);

    this.addSql(
      `drop policy "oauth_access_token_all_policy" on "oauth_access_token";`,
    );

    this.addSql(
      `drop policy "oauth_client_assertion_all_policy" on "oauth_client_assertion";`,
    );

    this.addSql(
      `drop policy "oauth_refresh_token_all_policy" on "oauth_refresh_token";`,
    );

    this.addSql(`drop policy "project_status_all_policy" on "project_status";`);

    this.addSql(`drop policy "session_select_policy" on "session";`);

    this.addSql(`drop policy "user_select_policy" on "user";`);
    this.addSql(`drop policy "user_update_policy" on "user";`);
    this.addSql(`drop policy "user_delete_policy" on "user";`);

    this.addSql(`drop policy "verification_all_policy" on "verification";`);

    this.addSql(
      `drop policy "workspace_invitation_all_policy" on "workspace_invitation";`,
    );
    this.addSql(
      `drop policy "workspace_invitation_recipient_select_policy" on "workspace_invitation";`,
    );

    this.addSql(
      `alter table "account" alter column "access_token_expires_at" type timestamptz(6) using ("access_token_expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "account" alter column "refresh_token_expires_at" type timestamptz(6) using ("refresh_token_expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "account_select_policy" on "account" for select to "authenticated" using ("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "api_key" alter column "last_modified_at" type timestamptz(6) using ("last_modified_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "api_key" alter column "revoked_at" type timestamptz(6) using ("revoked_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "api_key" alter column "last_used_at" type timestamptz(6) using ("last_used_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "api_key" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "api_key_all_policy" on "api_key" to "authenticated" using ((("owner_type" = 'user' AND "owner_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid) OR ("owner_type" = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = "owner_id" AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid)))) with check ((("owner_type" = 'user' AND "owner_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid) OR ("owner_type" = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = "owner_id" AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid))));`,
    );

    this.addSql(
      `alter table "custom_field_definition" alter column "deleted_at" type timestamptz(6) using ("deleted_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "custom_field_definition_all_policy" on "custom_field_definition" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "file" alter column "last_modified_at" type timestamptz(6) using ("last_modified_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "file_all_policy" on "file" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "file_update_active_only" on "file" as restrictive for update to "authenticated" using ("status" <> 'deleting') with check (true);`,
    );
    this.addSql(
      `create policy "file_delete_worker_only" on "file" as restrictive for delete to "authenticated" using (false);`,
    );

    this.addSql(
      `alter table "issue_status" alter column "archived_at" type timestamptz(6) using ("archived_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "issue_status_all_policy" on "issue_status" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "jwk" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );

    this.addSql(
      `alter table "oauth_access_token" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "oauth_access_token" alter column "revoked" type timestamptz(6) using ("revoked"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "oauth_access_token_all_policy" on "oauth_access_token" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_client_assertion" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "oauth_client_assertion_all_policy" on "oauth_client_assertion" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_refresh_token" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "revoked" type timestamptz(6) using ("revoked"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "rotated_at" type timestamptz(6) using ("rotated_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "rotation_replay_expires_at" type timestamptz(6) using ("rotation_replay_expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" alter column "auth_time" type timestamptz(6) using ("auth_time"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "oauth_refresh_token_all_policy" on "oauth_refresh_token" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "project_status" alter column "archived_at" type timestamptz(6) using ("archived_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "project_status_all_policy" on "project_status" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "session" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "session_select_policy" on "session" for select to "authenticated" using (true);`,
    );

    this.addSql(
      `alter table "user" alter column "ban_expires_at" type timestamptz(6) using ("ban_expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "user_select_policy" on "user" for select to "authenticated" using (true);`,
    );
    this.addSql(
      `create policy "user_update_policy" on "user" for update to "authenticated" using (true) with check (true);`,
    );
    this.addSql(
      `create policy "user_delete_policy" on "user" for delete to "authenticated" using (true);`,
    );

    this.addSql(
      `alter table "verification" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "verification_all_policy" on "verification" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "workspace_invitation" alter column "expires_at" type timestamptz(6) using ("expires_at"::timestamptz(6));`,
    );
    this.addSql(
      `create policy "workspace_invitation_all_policy" on "workspace_invitation" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "workspace_invitation_recipient_select_policy" on "workspace_invitation" for select to "authenticated" using ("email" = (select lower("recipient"."email") from "user" as "recipient" where "recipient"."id" = nullif(current_setting('app.auth.user.id', true), '')::uuid));`,
    );
  }
}
