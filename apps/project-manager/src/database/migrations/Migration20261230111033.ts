import { Migration } from '@mikro-orm/migrations';

export class Migration20261230111033 extends Migration {
  override name = 'Migration20261230111033';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "job" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "queue" text not null, "job_id" text not null, "name" text not null, "payload" jsonb null, "headers" jsonb null, "status" text not null, "progress" jsonb null, "return_value" jsonb null, "failed_reason" text null, "started_at" timestamptz(3) null, "finished_at" timestamptz(3) null, "last_event_ms" bigint not null default '0', "last_event_seq" bigint not null default '0', primary key ("id"));`,
    );
    this.addSql(
      `create index "job_system_created_id" on "job" ("created_at", "id") where "headers"->'auth'->>'userId' is null and "headers"->'auth'->>'workspaceId' is null;`,
    );
    this.addSql(
      `create index "job_auth_workspace_created_id" on "job" (("headers"->'auth'->>'workspaceId'), created_at, id);`,
    );
    this.addSql(
      `create index "job_auth_user_created_id" on "job" (("headers"->'auth'->>'userId'), created_at, id);`,
    );
    this.addSql(
      `alter table "job" add constraint "job_queue_job_id_unique" unique ("queue", "job_id");`,
    );

    this.addSql(
      `create table "jwk" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "public_key" jsonb not null, "private_key" text not null, "expires_at" timestamptz(3) not null, primary key ("id"));`,
    );

    this.addSql(
      `create table "oauth_client_assertion" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "expires_at" timestamptz(3) not null, "digest" text not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_client_assertion" add constraint "oauth_client_assertion_digest_unique" unique ("digest");`,
    );

    this.addSql(
      `create table "oauth_resource" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "identifier" text not null, "name" text not null, "access_token_ttl" int null, "refresh_token_ttl" int null, "signing_algorithm" text null, "signing_key_id" text null, "allowed_scopes" text[] null, "custom_claims" jsonb null, "dpop_bound_access_tokens_required" boolean null, "disabled" boolean null, "policy_version" int null, "metadata" jsonb null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_resource" add constraint "oauth_resource_identifier_unique" unique ("identifier");`,
    );

    this.addSql(
      `create table "user" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "name" varchar(255) not null, "searchable_name" tsvector null, "email" varchar(255) not null, "email_verified" boolean not null, "image" varchar(255) null, "timezone" text not null default 'UTC', "language" text not null default 'en', "roles" text[] not null, "permissions" text[] not null, "banned" boolean not null default false, "ban_reason" varchar(255) null, "ban_expires_at" timestamptz(3) null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "user" add constraint "user_email_unique" unique ("email");`,
    );
    this.addSql(
      `create index "user_searchable_name_index" on "public"."user" using gin("searchable_name");`,
    );
    this.addSql(
      `create index "user_created_at_index" on "user" ("created_at");`,
    );

    this.addSql(
      `create table "system_account" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "name" varchar(255) not null, "searchable_name" tsvector null, "enabled" boolean not null default true, "permissions" text[] not null default '{}', "created_by_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `create index "system_account_searchable_name_index" on "public"."system_account" using gin("searchable_name");`,
    );
    this.addSql(
      `create index "system_account_created_at_index" on "system_account" ("created_at");`,
    );

    this.addSql(
      `create table "session" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "token" text not null, "user_id" uuid not null, "expires_at" timestamptz(3) not null, "ip_address" text null, "user_agent" text null, "impersonated_by_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "session" add constraint "session_token_unique" unique ("token");`,
    );
    this.addSql(
      `create index "session_user_id_index" on "session" ("user_id");`,
    );

    this.addSql(
      `create table "oauth_client" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "client_id" text not null, "client_secret" text null, "client_discovery_id" text null, "disabled" boolean null, "skip_consent" boolean null, "enable_end_session" boolean null, "subject_type" text null, "scopes" text[] null, "client_credentials_scopes" text[] null, "user_id" uuid null, "name" text null, "uri" text null, "icon" text null, "contacts" text[] null, "tos" text null, "policy" text null, "software_id" text null, "software_version" text null, "software_statement" text null, "redirect_uris" text[] not null, "post_logout_redirect_uris" text[] null, "backchannel_logout_uri" text null, "backchannel_logout_session_required" boolean null, "token_endpoint_auth_method" text null, "application_type" text null, "jwks" text null, "jwks_uri" text null, "grant_types" text[] null, "response_types" text[] null, "require_pkce" boolean null, "dpop_bound_access_tokens" boolean null, "reference_id" text null, "metadata" jsonb null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_client" add constraint "oauth_client_client_id_unique" unique ("client_id");`,
    );
    this.addSql(
      `create index "oauth_client_user_id_index" on "oauth_client" ("user_id");`,
    );
    this.addSql(
      `create index "oauth_client_reference_id_index" on "oauth_client" ("reference_id");`,
    );

    this.addSql(
      `create table "oauth_refresh_token" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "token" text not null, "client_id" text not null, "session_id" uuid null, "user_id" uuid not null, "reference_id" text null, "authorization_code_id" text null, "resources" text[] null, "requested_user_info_claims" text[] null, "expires_at" timestamptz(3) not null, "revoked" timestamptz(3) null, "rotated_at" timestamptz(3) null, "rotation_replay_response" text null, "rotation_replay_expires_at" timestamptz(3) null, "auth_time" timestamptz(3) null, "confirmation" jsonb null, "scopes" text[] not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_token_unique" unique ("token");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_client_id_index" on "oauth_refresh_token" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_session_id_index" on "oauth_refresh_token" ("session_id");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_user_id_index" on "oauth_refresh_token" ("user_id");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_reference_id_index" on "oauth_refresh_token" ("reference_id");`,
    );
    this.addSql(
      `create index "oauth_refresh_token_authorization_code_id_index" on "oauth_refresh_token" ("authorization_code_id");`,
    );

    this.addSql(
      `create table "oauth_consent" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "client_id" text not null, "user_id" uuid null, "reference_id" text null, "resources" text[] null, "requested_user_info_claims" text[] null, "scopes" text[] not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "oauth_consent_client_id_index" on "oauth_consent" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_consent_user_id_index" on "oauth_consent" ("user_id");`,
    );
    this.addSql(
      `create index "oauth_consent_reference_id_index" on "oauth_consent" ("reference_id");`,
    );
    this.addSql(
      `alter table "oauth_consent" add constraint "oauth_consent_user_id_client_id_reference_id_unique" unique ("user_id", "client_id", "reference_id");`,
    );

    this.addSql(
      `create table "oauth_client_resource" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "client_id" text not null, "resource_id" text not null, "metadata" jsonb null, primary key ("id"));`,
    );
    this.addSql(
      `create index "oauth_client_resource_client_id_index" on "oauth_client_resource" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_client_resource_resource_id_index" on "oauth_client_resource" ("resource_id");`,
    );
    this.addSql(
      `alter table "oauth_client_resource" add constraint "oauth_client_resource_client_id_resource_id_unique" unique ("client_id", "resource_id");`,
    );

    this.addSql(
      `create table "oauth_access_token" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "token" text not null, "client_id" text not null, "session_id" uuid null, "user_id" uuid null, "reference_id" text null, "authorization_code_id" text null, "resources" text[] null, "requested_user_info_claims" text[] null, "refresh_id" uuid null, "expires_at" timestamptz(3) not null, "revoked" timestamptz(3) null, "confirmation" jsonb null, "scopes" text[] not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_token_unique" unique ("token");`,
    );
    this.addSql(
      `create index "oauth_access_token_client_id_index" on "oauth_access_token" ("client_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_session_id_index" on "oauth_access_token" ("session_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_user_id_index" on "oauth_access_token" ("user_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_reference_id_index" on "oauth_access_token" ("reference_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_authorization_code_id_index" on "oauth_access_token" ("authorization_code_id");`,
    );
    this.addSql(
      `create index "oauth_access_token_refresh_id_index" on "oauth_access_token" ("refresh_id");`,
    );

    this.addSql(
      `create table "account" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "account_id" text not null, "provider_id" text not null, "user_id" uuid not null, "access_token" text null, "refresh_token" text null, "id_token" text null, "access_token_expires_at" timestamptz(3) null, "refresh_token_expires_at" timestamptz(3) null, "scope" text null, "password" text null, primary key ("id"));`,
    );
    this.addSql(
      `create index "account_user_id_index" on "account" ("user_id");`,
    );
    this.addSql(
      `alter table "account" add constraint "account_provider_id_account_id_unique" unique ("provider_id", "account_id");`,
    );

    this.addSql(
      `create table "verification" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "identifier" text not null, "value" text not null, "expires_at" timestamptz(3) not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "verification_identifier_index" on "verification" ("identifier");`,
    );

    this.addSql(
      `create table "workspace" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "name" varchar(255) not null, "timezone" text not null default 'UTC', "language" text not null default 'en', "slug" text not null, "searchable_name" tsvector null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "workspace" add constraint "workspace_slug_unique" unique ("slug");`,
    );
    this.addSql(
      `create index "workspace_searchable_name_index" on "public"."workspace" using gin("searchable_name");`,
    );
    this.addSql(
      `create index "workspace_created_at_index" on "workspace" ("created_at");`,
    );

    this.addSql(
      `create table "project_status" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "position" text collate "C" not null, "name" text not null, "color" text not null default '#64748b', "description" text null, "type" text not null, "indefinite" boolean not null default false, "archived_at" timestamptz(3) null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "project_status" add constraint "project_status_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "issue_status" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "position" text collate "C" not null, "name" text not null, "searchable_name" tsvector null, "color" text not null default '#64748b', "description" text null, "type" text not null, "archived_at" timestamptz(3) null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_status_searchable_name_index" on "public"."issue_status" using gin("searchable_name");`,
    );
    this.addSql(
      `alter table "issue_status" add constraint "issue_status_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "issue_sequence" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "last_number" int not null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "issue_sequence" add constraint "issue_sequence_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "issue_sequence" add constraint "issue_sequence_workspace_id_unique" unique ("workspace_id");`,
    );

    this.addSql(
      `create table "cycle" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "number" int not null, "name" varchar(120) null, "description" text null, "duration_weeks" int not null, "archived_at" timestamptz(3) null, "started_at" timestamptz(3) null, "start_date" date not null, "end_date" date not null, "closed_at" timestamptz(3) null, primary key ("id"));`,
    );
    this.addSql(
      `create index "cycle_closed_at_end_date_index" on "cycle" ("closed_at", "end_date");`,
    );
    this.addSql(
      `alter table "cycle" add constraint "cycle_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "cycle" add constraint "cycle_workspace_id_number_unique" unique ("workspace_id", "number");`,
    );

    this.addSql(
      `create table "custom_field_definition" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "owner_type" text not null, "key" text not null, "name" text not null, "description" text null, "type" text not null, "validations" jsonb not null default '{}', "read_roles" text[] null, "write_roles" text[] null, "position" text collate "C" null, "deleted_at" timestamptz(3) null, primary key ("id"));`,
    );
    this.addSql(
      `create index "custom_field_definition_id_index" on "custom_field_definition" ("id") where "deleted_at" is not null;`,
    );
    this.addSql(
      `alter table "custom_field_definition" add constraint "custom_field_definition_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `create unique index "custom_field_definition_workspace_id_owner_type_key_unique" on "custom_field_definition" ("workspace_id", "owner_type", "key") where "deleted_at" is null;`,
    );

    this.addSql(
      `create table "agent_memory" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "owner_key" text not null, "working_memory" text null, "metadata" jsonb null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "agent_memory" add constraint "agent_memory_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "agent_memory" add constraint "agent_memory_workspace_id_owner_key_unique" unique ("workspace_id", "owner_key");`,
    );

    this.addSql(
      `create table "agent_conversation" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "resource_id" uuid not null, "title" text null, "metadata" jsonb null, primary key ("id"));`,
    );
    this.addSql(
      `create index "agent_conversation_workspace_id_resource_id_updated_at_id_index" on "agent_conversation" ("workspace_id", "resource_id", "updated_at", "id");`,
    );
    this.addSql(
      `alter table "agent_conversation" add constraint "agent_conversation_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "agent_message" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "conversation_id" uuid not null, "role" text not null, "content" jsonb not null, "type" text null, "visible" boolean not null default false, primary key ("id"));`,
    );
    this.addSql(
      `create index "agent_message_workspace_id_conversation_id_created_at_id_index" on "agent_message" ("workspace_id", "conversation_id", "created_at", "id");`,
    );
    this.addSql(
      `alter table "agent_message" add constraint "agent_message_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "workspace_invitation" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "email" varchar(255) not null, "roles" text[] not null default '{member}', "status" text not null default 'PENDING', "expires_at" timestamptz(3) not null, "inviter_id" uuid not null, "workspace_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "workspace_invitation_workspace_id_index" on "workspace_invitation" ("workspace_id");`,
    );
    this.addSql(
      `create index "workspace_invitation_status_index" on "workspace_invitation" ("status");`,
    );
    this.addSql(
      `create index "workspace_invitation_email_index" on "workspace_invitation" ("email");`,
    );
    this.addSql(
      `create index "workspace_invitation_created_at_index" on "workspace_invitation" ("created_at");`,
    );
    this.addSql(
      `create unique index "workspace_invitation_email_workspace_id_unique" on "workspace_invitation" ("email", "workspace_id") where "status" = 'PENDING';`,
    );

    this.addSql(
      `create table "workspace_member" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "name" varchar(255) not null, "searchable_name" tsvector null, "email" varchar(255) null, "roles" text[] not null default '{member}', "type" text generated always as (case when "user_id" is null then 'SERVICE_ACCOUNT' else 'USER' end) stored not null, "status" text not null default 'ACTIVE', "permissions" text[] not null default '{}', "user_id" uuid null, "workspace_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "workspace_member_searchable_name_index" on "public"."workspace_member" using gin("searchable_name");`,
    );
    this.addSql(
      `create index "workspace_member_workspace_id_index" on "workspace_member" ("workspace_id");`,
    );
    this.addSql(
      `create index "workspace_member_user_id_index" on "workspace_member" ("user_id");`,
    );
    this.addSql(
      `create index "workspace_member_created_at_index" on "workspace_member" ("created_at");`,
    );
    this.addSql(
      `alter table "workspace_member" add constraint "workspace_member_user_id_workspace_id_unique" unique ("user_id", "workspace_id");`,
    );

    this.addSql(
      `create table "workspace_custom_view" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "name" text not null, "resource_type" text not null, "definition" jsonb not null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "owner_id" uuid not null, "shared" boolean not null default false, primary key ("id"));`,
    );
    this.addSql(
      `create index "workspace_custom_view_workspace_id_resource_type_id_index" on "workspace_custom_view" ("workspace_id", "resource_type", "id");`,
    );
    this.addSql(
      `alter table "workspace_custom_view" add constraint "workspace_custom_view_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "project_label" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "is_group" boolean not null default false, "retired_at" timestamptz(3) null, "retired_by_id" uuid null, "group_type" text null, "parent_id" uuid null, "name" text not null, "color" text not null, "description" text null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_workspace_id_name_unique" unique ("workspace_id", "name");`,
    );

    this.addSql(
      `create table "project" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "archived_at" timestamptz null, "archived_by_id" uuid null, "trashed_at" timestamptz null, "trashed_by_id" uuid null, "custom_fields" jsonb not null default '{}', "name" text not null, "description" text null, "start_date" date null, "target_date" date null, "priority" int null, "status_id" uuid not null, "leader_id" uuid null, "searchable_text" tsvector null, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_trashed_at_index" on "project" ("trashed_at");`,
    );
    this.addSql(
      `create index "project_custom_fields_index" on "project" using gin ("custom_fields");`,
    );
    this.addSql(
      `create index "project_searchable_text_index" on "public"."project" using gin("searchable_text");`,
    );
    this.addSql(
      `create index "project_workspace_id_leader_id_index" on "project" ("workspace_id", "leader_id");`,
    );
    this.addSql(
      `create index "project_workspace_id_status_id_index" on "project" ("workspace_id", "status_id");`,
    );
    this.addSql(
      `alter table "project" add constraint "project_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "project_history" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "source_id" uuid not null, "changed_fields" text[] not null, "name" text not null, "description" text null, "start_date" date null, "target_date" date null, "priority" int null, "status_id" uuid not null, "leader_id" uuid null, "custom_fields" jsonb not null, "trashed_at" timestamptz null, "trashed_by_id" uuid null, "archived_at" timestamptz null, "archived_by_id" uuid null, "created_by_id" uuid null, "actor_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_history_workspace_id_source_id_created_at_id_index" on "project_history" ("workspace_id", "source_id", "created_at" DESC, "id" DESC);`,
    );
    this.addSql(
      `alter table "project_history" add constraint "project_history_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "project_comment" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "body" text not null, "searchable_body" tsvector null, "project_id" uuid not null, "parent_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_comment_searchable_body_index" on "public"."project_comment" using gin("searchable_body");`,
    );
    this.addSql(
      `create index "project_comment_project_id_workspace_id_parent_id__8c74c_index" on "project_comment" ("project_id", "workspace_id", "parent_id", "created_at");`,
    );
    this.addSql(
      `alter table "project_comment" add constraint "project_comment_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "project_member" ("project_id" uuid not null, "member_id" uuid not null, primary key ("project_id", "member_id"));`,
    );
    this.addSql(
      `create index "project_member_member_id_index" on "project_member" ("member_id");`,
    );

    this.addSql(
      `create table "project_label_assignment" ("project_id" uuid not null, "label_id" uuid not null, primary key ("project_id", "label_id"));`,
    );
    this.addSql(
      `create index "project_label_assignment_label_id_index" on "project_label_assignment" ("label_id");`,
    );

    this.addSql(
      `create table "issue_label" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "is_group" boolean not null default false, "retired_at" timestamptz(3) null, "retired_by_id" uuid null, "group_type" text null, "parent_id" uuid null, "name" text not null, "color" text not null, "description" text null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_workspace_id_name_unique" unique ("workspace_id", "name");`,
    );

    this.addSql(
      `create table "issue" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "archived_at" timestamptz null, "archived_by_id" uuid null, "trashed_at" timestamptz null, "trashed_by_id" uuid null, "position" text collate "C" not null, "custom_fields" jsonb not null default '{}', "trash_source_id" uuid null, "number" int not null, "title" varchar(240) not null, "description" text null, "searchable_text" tsvector null, "priority" int null, "estimate" int null, "due_date" date null, "started_at" timestamptz(3) null, "completed_at" timestamptz(3) null, "canceled_at" timestamptz(3) null, "triage_snoozed_until" timestamptz(3) null, "assignee_id" uuid null, "cycle_id" uuid null, "project_id" uuid null, "status_id" uuid not null, "parent_id" uuid null, "sub_issue_position" text collate "C" null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_trashed_at_index" on "issue" ("trashed_at");`,
    );
    this.addSql(
      `create index "issue_custom_fields_index" on "issue" using gin ("custom_fields");`,
    );
    this.addSql(
      `create index "issue_searchable_text_index" on "public"."issue" using gin("searchable_text");`,
    );
    this.addSql(
      `create index "issue_cycle_id_workspace_id_index" on "issue" ("cycle_id", "workspace_id");`,
    );
    this.addSql(
      `create index "issue_parent_id_workspace_id_index" on "issue" ("parent_id", "workspace_id");`,
    );
    this.addSql(
      `create index "issue_workspace_id_status_id_triage_snoozed_until_index" on "issue" ("workspace_id", "status_id", "triage_snoozed_until");`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_id_position_unique" unique ("workspace_id", "position");`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_id_number_unique" unique ("workspace_id", "number");`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_parent_id_workspace_id_sub_issue_position_unique" unique ("parent_id", "workspace_id", "sub_issue_position");`,
    );

    this.addSql(
      `create table "issue_suggestion" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "issue_id" uuid not null, "type" text not null, "score" int not null, "status" text not null default 'ACTIVE', "auto_applied" boolean not null default false, "reviewed_by_id" uuid null, "status_changed_at" timestamptz(3) not null, "dismissal_reason" text null, "suggested_assignee_id" uuid null, "suggested_project_id" uuid null, "suggested_label_id" uuid null, "suggested_issue_id" uuid null, "reasons" jsonb not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_suggestion_workspace_id_issue_id_status_index" on "issue_suggestion" ("workspace_id", "issue_id", "status");`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `create unique index "issue_suggestion_issue_id_type_suggested_issue_id_unique" on "issue_suggestion" ("issue_id", "type", "suggested_issue_id") where status = 'ACTIVE' and suggested_issue_id is not null;`,
    );
    this.addSql(
      `create unique index "issue_suggestion_issue_id_type_suggested_label_id_unique" on "issue_suggestion" ("issue_id", "type", "suggested_label_id") where status = 'ACTIVE' and suggested_label_id is not null;`,
    );
    this.addSql(
      `create unique index "issue_suggestion_issue_id_type_suggested_project_id_unique" on "issue_suggestion" ("issue_id", "type", "suggested_project_id") where status = 'ACTIVE' and suggested_project_id is not null;`,
    );
    this.addSql(
      `create unique index "issue_suggestion_issue_id_type_suggested_assignee_id_unique" on "issue_suggestion" ("issue_id", "type", "suggested_assignee_id") where status = 'ACTIVE' and suggested_assignee_id is not null;`,
    );

    this.addSql(
      `create table "issue_relation" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "attachment_transfers" jsonb null, "type" text not null, "issue_id" uuid not null, "related_issue_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_relation_related_issue_id_workspace_id_index" on "issue_relation" ("related_issue_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `create unique index "issue_relation_issue_id_workspace_id_unique" on "issue_relation" ("issue_id", "workspace_id") where type = 'DUPLICATE';`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_issue_id_workspace_id_related_issu_0daf9_unique" unique ("issue_id", "workspace_id", "related_issue_id", "type");`,
    );

    this.addSql(
      `create table "issue_history" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "source_id" uuid not null, "changed_fields" text[] not null, "number" int not null, "title" varchar(240) not null, "description" text null, "priority" int null, "estimate" int null, "due_date" date null, "started_at" timestamptz(3) null, "completed_at" timestamptz(3) null, "canceled_at" timestamptz(3) null, "triage_snoozed_until" timestamptz(3) null, "assignee_id" uuid null, "cycle_id" uuid null, "project_id" uuid null, "status_id" uuid not null, "parent_id" uuid null, "sub_issue_position" text collate "C" null, "custom_fields" jsonb not null, "position" text collate "C" not null, "trashed_at" timestamptz null, "trashed_by_id" uuid null, "archived_at" timestamptz null, "archived_by_id" uuid null, "created_by_id" uuid null, "actor_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_history_workspace_id_source_id_created_at_id_index" on "issue_history" ("workspace_id", "source_id", "created_at" DESC, "id" DESC);`,
    );
    this.addSql(
      `alter table "issue_history" add constraint "issue_history_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "issue_comment" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "body" text not null, "searchable_body" tsvector null, "issue_id" uuid not null, "parent_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_comment_searchable_body_index" on "public"."issue_comment" using gin("searchable_body");`,
    );
    this.addSql(
      `create index "issue_comment_issue_id_workspace_id_parent_id_created_at_index" on "issue_comment" ("issue_id", "workspace_id", "parent_id", "created_at");`,
    );
    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "issue_label_assignment" ("issue_id" uuid not null, "label_id" uuid not null, primary key ("issue_id", "label_id"));`,
    );
    this.addSql(
      `create index "issue_label_assignment_label_id_index" on "issue_label_assignment" ("label_id");`,
    );

    this.addSql(
      `create table "file" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "kind" text not null, "last_modified_at" timestamptz(3) null, "filename" text not null, "searchable_text" tsvector null, "mime_type" text null, "size" int null, "alt" text null, "storage_key" text null, "original_source" text null, "status" text not null default 'PENDING', "workspace_id" uuid null, "created_by_id" uuid null, "last_modified_by_id" uuid null, primary key ("id"));`,
    );
    this.addSql(`create index "file_kind_index" on "file" ("kind");`);
    this.addSql(
      `create index "file_searchable_text_index" on "public"."file" using gin("searchable_text");`,
    );
    this.addSql(
      `create index "file_id_index" on "file" ("id") where ("workspace_id" is null or "status" != 'READY');`,
    );
    this.addSql(
      `create index "file_workspace_id_created_at_index" on "file" ("workspace_id", "created_at");`,
    );
    this.addSql(
      `alter table "file" add constraint "file_storage_key_unique" unique ("storage_key");`,
    );
    this.addSql(
      `alter table "file" add constraint "file_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );

    this.addSql(
      `create table "project_description_files" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "file_id" uuid not null, "project_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_description_files_file_id_workspace_id_index" on "project_description_files" ("file_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "project_description_files" add constraint "project_description_files_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "project_description_files" add constraint "project_description_files_project_id_workspace_id_1d90a_unique" unique ("project_id", "workspace_id", "file_id");`,
    );

    this.addSql(
      `create table "project_comment_body_files" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "file_id" uuid not null, "comment_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_comment_body_files_file_id_workspace_id_index" on "project_comment_body_files" ("file_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "project_comment_body_files" add constraint "project_comment_body_files_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "project_comment_body_files" add constraint "project_comment_body_files_comment_id_workspace_i_9ea83_unique" unique ("comment_id", "workspace_id", "file_id");`,
    );

    this.addSql(
      `create table "project_attachments" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "file_id" uuid not null, "project_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_attachments_file_id_workspace_id_index" on "project_attachments" ("file_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "project_attachments" add constraint "project_attachments_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "project_attachments" add constraint "project_attachments_project_id_workspace_id_file_id_unique" unique ("project_id", "workspace_id", "file_id");`,
    );

    this.addSql(
      `create table "issue_description_files" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "file_id" uuid not null, "issue_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_description_files_file_id_workspace_id_index" on "issue_description_files" ("file_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "issue_description_files" add constraint "issue_description_files_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "issue_description_files" add constraint "issue_description_files_issue_id_workspace_id_file_id_unique" unique ("issue_id", "workspace_id", "file_id");`,
    );

    this.addSql(
      `create table "issue_comment_body_files" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "file_id" uuid not null, "comment_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_comment_body_files_file_id_workspace_id_index" on "issue_comment_body_files" ("file_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" add constraint "issue_comment_body_files_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" add constraint "issue_comment_body_files_comment_id_workspace_id_file_id_unique" unique ("comment_id", "workspace_id", "file_id");`,
    );

    this.addSql(
      `create table "issue_attachments" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "file_id" uuid not null, "issue_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_attachments_file_id_workspace_id_index" on "issue_attachments" ("file_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "issue_attachments" add constraint "issue_attachments_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "issue_attachments" add constraint "issue_attachments_issue_id_workspace_id_file_id_unique" unique ("issue_id", "workspace_id", "file_id");`,
    );

    this.addSql(
      `create table "api_key" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "kind" text not null, "name" varchar(255) not null, "searchable_name" tsvector null, "start" varchar(255) null, "prefix" varchar(255) null, "key" text not null, "last_modified_at" timestamptz(3) null, "revoked_at" timestamptz(3) null, "permissions" text[] not null default '{}', "last_used_at" timestamptz(3) null, "expires_at" timestamptz(3) null, "created_by_user_id" uuid null, "last_modified_by_user_id" uuid null, "revoked_by_user_id" uuid null, "created_by_workspace_member_id" uuid null, "last_modified_by_workspace_member_id" uuid null, "revoked_by_workspace_member_id" uuid null, "user_id" uuid null, "member_id" uuid null, "system_account_id" uuid null, primary key ("id"));`,
    );
    this.addSql(`create index "api_key_kind_index" on "api_key" ("kind");`);
    this.addSql(
      `alter table "api_key" add constraint "api_key_key_unique" unique ("key");`,
    );
    this.addSql(
      `create index "api_key_created_by_user_id_index" on "api_key" ("created_by_user_id");`,
    );
    this.addSql(
      `create index "api_key_last_modified_by_user_id_index" on "api_key" ("last_modified_by_user_id");`,
    );
    this.addSql(
      `create index "api_key_revoked_by_user_id_index" on "api_key" ("revoked_by_user_id");`,
    );
    this.addSql(
      `create index "api_key_created_by_workspace_member_id_index" on "api_key" ("created_by_workspace_member_id");`,
    );
    this.addSql(
      `create index "api_key_last_modified_by_workspace_member_id_index" on "api_key" ("last_modified_by_workspace_member_id");`,
    );
    this.addSql(
      `create index "api_key_revoked_by_workspace_member_id_index" on "api_key" ("revoked_by_workspace_member_id");`,
    );
    this.addSql(
      `create index "api_key_user_id_index" on "api_key" ("user_id");`,
    );
    this.addSql(
      `create index "api_key_member_id_index" on "api_key" ("member_id");`,
    );
    this.addSql(
      `create index "api_key_system_account_id_index" on "api_key" ("system_account_id");`,
    );
    this.addSql(
      `create index "api_key_searchable_name_index" on "public"."api_key" using gin("searchable_name");`,
    );
    this.addSql(
      `create index "api_key_created_at_index" on "api_key" ("created_at");`,
    );
    this.addSql(`create index "api_key_prefix_index" on "api_key" ("prefix");`);
    this.addSql(`create index "api_key_key_index" on "api_key" ("key");`);

    this.addSql(
      `create table "agent_skill" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "name" text not null, "title" text not null, "description" text not null, "instructions" text not null, "member_id" uuid null, primary key ("id"));`,
    );
    this.addSql(
      `alter table "agent_skill" add constraint "agent_skill_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "agent_skill" add constraint "agent_skill_member_id_name_unique" unique ("member_id", "name");`,
    );
    this.addSql(
      `create unique index "agent_skill_workspace_id_name_unique" on "agent_skill" ("workspace_id", "name") where member_id is null;`,
    );

    this.addSql(
      `create table "workspace_settings" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "default_issue_status_id" uuid null, "triage_intelligence_assignee_mode" text not null default 'SUGGEST', "triage_intelligence_project_mode" text not null default 'SUGGEST', "triage_intelligence_label_mode" text not null default 'SUGGEST', "triage_intelligence_related_issue_mode" text not null default 'SUGGEST', "triage_intelligence_similar_issue_mode" text not null default 'SUGGEST', "triage_enabled" boolean not null default false, "triage_require_priority" boolean not null default false, "issue_estimation_type" text not null default 'NOT_USED', "issue_estimation_allow_zero" boolean not null default false, "issue_estimation_extended" boolean not null default false, "default_issue_estimate" int not null default 1, "cycles_enabled" boolean not null default false, "cycle_duration" int not null default 2, "cycle_cooldown_time" int not null default 0, "cycle_start_day" int not null default 1, "upcoming_cycle_count" int not null default 2, "cycle_issue_auto_assign_started" boolean not null default true, "cycle_issue_auto_assign_completed" boolean not null default true, "cycle_lock_to_active" boolean not null default false, primary key ("id"));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_workspace_id_unique" unique ("workspace_id");`,
    );

    this.addSql(
      `alter table "job" add constraint "job_status_check" check ("status" in ('prioritized', 'unknown', 'waiting', 'active', 'completed', 'failed', 'delayed', 'waiting-children'));`,
    );
    this.addSql(
      `create or replace function "job_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "job" for each ROW execute function "job_set_updated_at_fn"();`,
    );

    this.addSql(
      `create or replace function "jwk_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "jwk" for each ROW execute function "jwk_set_updated_at_fn"();`,
    );

    this.addSql(
      `create or replace function "oauth_client_assertion_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_client_assertion" for each ROW execute function "oauth_client_assertion_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "oauth_client_assertion" enable row level security;`,
    );
    this.addSql(
      `create policy "oauth_client_assertion_all_policy" on "oauth_client_assertion" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `create or replace function "oauth_resource_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_resource" for each ROW execute function "oauth_resource_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "oauth_resource" enable row level security;`);
    this.addSql(
      `create policy "oauth_resource_all_policy" on "oauth_resource" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `create or replace function "user_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "user" for each ROW execute function "user_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "user" enable row level security;`);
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
      `alter table "system_account" add constraint "system_account_created_by_id_foreign" foreign key ("created_by_id") references "user" ("id") on delete set null;`,
    );
    this.addSql(
      `create or replace function "system_account_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "system_account" for each ROW execute function "system_account_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "system_account" enable row level security;`);
    this.addSql(
      `create policy "system_account_all_policy" on "system_account" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "session" add constraint "session_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "session" add constraint "session_impersonated_by_id_foreign" foreign key ("impersonated_by_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "session_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "session" for each ROW execute function "session_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "session" enable row level security;`);
    this.addSql(
      `create policy "session_select_policy" on "session" for select to "authenticated" using (true);`,
    );

    this.addSql(
      `alter table "oauth_client" add constraint "oauth_client_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "oauth_client_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_client" for each ROW execute function "oauth_client_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "oauth_client" enable row level security;`);
    this.addSql(
      `create policy "oauth_client_all_policy" on "oauth_client" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_session_id_foreign" foreign key ("session_id") references "session" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" add constraint "oauth_refresh_token_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "oauth_refresh_token_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_refresh_token" for each ROW execute function "oauth_refresh_token_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "oauth_refresh_token" enable row level security;`);
    this.addSql(
      `create policy "oauth_refresh_token_all_policy" on "oauth_refresh_token" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_consent" add constraint "oauth_consent_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_consent" add constraint "oauth_consent_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "oauth_consent_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_consent" for each ROW execute function "oauth_consent_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "oauth_consent" enable row level security;`);
    this.addSql(
      `create policy "oauth_consent_all_policy" on "oauth_consent" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_client_resource" add constraint "oauth_client_resource_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_client_resource" add constraint "oauth_client_resource_resource_id_foreign" foreign key ("resource_id") references "oauth_resource" ("identifier") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "oauth_client_resource_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_client_resource" for each ROW execute function "oauth_client_resource_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "oauth_client_resource" enable row level security;`,
    );
    this.addSql(
      `create policy "oauth_client_resource_all_policy" on "oauth_client_resource" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_client_id_foreign" foreign key ("client_id") references "oauth_client" ("client_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_session_id_foreign" foreign key ("session_id") references "session" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "oauth_access_token" add constraint "oauth_access_token_refresh_id_foreign" foreign key ("refresh_id") references "oauth_refresh_token" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "oauth_access_token_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "oauth_access_token" for each ROW execute function "oauth_access_token_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "oauth_access_token" enable row level security;`);
    this.addSql(
      `create policy "oauth_access_token_all_policy" on "oauth_access_token" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "account" add constraint "account_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "account_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "account" for each ROW execute function "account_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "account" enable row level security;`);
    this.addSql(
      `create policy "account_select_policy" on "account" for select to "authenticated" using ("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid);`,
    );

    this.addSql(
      `create or replace function "verification_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "verification" for each ROW execute function "verification_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "verification" enable row level security;`);
    this.addSql(
      `create policy "verification_all_policy" on "verification" to "anonymous", "authenticated" using (false) with check (false);`,
    );

    this.addSql(
      `alter table "workspace" add constraint "workspace_slug_check" check (char_length("slug") >= 3 and char_length("slug") <= 30 and "slug" collate "C" ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*\$');`,
    );
    this.addSql(
      `create or replace function "workspace_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "workspace" for each ROW execute function "workspace_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "workspace" enable row level security;`);
    this.addSql(
      `create policy "workspace_select_policy" on "workspace" for select to "authenticated", "anonymous" using (true);`,
    );
    this.addSql(
      `create policy "workspace_update_policy" on "workspace" for update to "authenticated" using ("id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "workspace_delete_policy" on "workspace" for delete to "authenticated" using ("id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "project_status" add constraint "project_status_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_status" add constraint "project_status_position_check" check (position ~ '^[!-~]*["-~]\$');`,
    );
    this.addSql(
      `alter table "project_status" add constraint "project_status_type_check" check ("type" in ('BACKLOG', 'PLANNED', 'STARTED', 'COMPLETED', 'CANCELED'));`,
    );
    this.addSql(
      `create or replace function "project_status_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_status" for each ROW execute function "project_status_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "project_status" enable row level security;`);
    this.addSql(
      `create policy "project_status_all_policy" on "project_status" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_status" add constraint "issue_status_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_status" add constraint "issue_status_position_check" check (position ~ '^[!-~]*["-~]\$');`,
    );
    this.addSql(
      `alter table "issue_status" add constraint "issue_status_type_check" check ("type" in ('TRIAGE', 'BACKLOG', 'UNSTARTED', 'STARTED', 'COMPLETED', 'CANCELED', 'DUPLICATE'));`,
    );
    this.addSql(
      `create or replace function "issue_status_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_status" for each ROW execute function "issue_status_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "issue_status" enable row level security;`);
    this.addSql(
      `create policy "issue_status_all_policy" on "issue_status" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_sequence" add constraint "issue_sequence_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "issue_sequence_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_sequence" for each ROW execute function "issue_sequence_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "issue_sequence" enable row level security;`);
    this.addSql(
      `create policy "issue_sequence_all_policy" on "issue_sequence" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "cycle" add constraint "cycle_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "cycle" add constraint "cycle_duration_check" check (end_date >= start_date and duration_weeks between 1 and 8);`,
    );
    this.addSql(
      `create or replace function "cycle_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "cycle" for each ROW execute function "cycle_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "cycle" enable row level security;`);
    this.addSql(
      `create policy "cycle_all_policy" on "cycle" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "custom_field_definition" add constraint "custom_field_definition_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "custom_field_definition" add constraint "custom_field_definition_key_check" check (key ~ '^[a-z][a-z0-9_]{0,63}\$');`,
    );
    this.addSql(
      `alter table "custom_field_definition" add constraint "custom_field_definition_type_check" check ("type" in ('TEXT', 'TEXT_LIST', 'TEXTAREA', 'INTEGER', 'INTEGER_LIST', 'DECIMAL', 'DECIMAL_LIST', 'BOOLEAN', 'DATE', 'DATE_LIST', 'DATETIME', 'DATETIME_LIST', 'URL', 'URL_LIST', 'MONEY', 'JSON'));`,
    );
    this.addSql(
      `create or replace function "custom_field_definition_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "custom_field_definition" for each ROW execute function "custom_field_definition_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "custom_field_definition" enable row level security;`,
    );
    this.addSql(
      `create policy "custom_field_definition_all_policy" on "custom_field_definition" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "agent_memory" add constraint "agent_memory_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "agent_memory_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "agent_memory" for each ROW execute function "agent_memory_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "agent_memory" enable row level security;`);
    this.addSql(
      `create policy "agent_memory_all_policy" on "agent_memory" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "agent_conversation" add constraint "agent_conversation_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "agent_conversation_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "agent_conversation" for each ROW execute function "agent_conversation_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "agent_conversation" enable row level security;`);
    this.addSql(
      `create policy "agent_conversation_all_policy" on "agent_conversation" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "agent_message" add constraint "agent_message_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "agent_message" add constraint "agent_message_conversation_id_workspace_id_foreign" foreign key ("conversation_id", "workspace_id") references "agent_conversation" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "agent_message_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "agent_message" for each ROW execute function "agent_message_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "agent_message" enable row level security;`);
    this.addSql(
      `create policy "agent_message_all_policy" on "agent_message" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "workspace_invitation" add constraint "workspace_invitation_inviter_id_foreign" foreign key ("inviter_id") references "user" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_invitation" add constraint "workspace_invitation_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_invitation" add constraint "workspace_invitation_status_check" check ("status" in ('ACCEPTED', 'CANCELED', 'PENDING', 'REJECTED'));`,
    );
    this.addSql(
      `create or replace function "workspace_invitation_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "workspace_invitation" for each ROW execute function "workspace_invitation_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "workspace_invitation" enable row level security;`,
    );
    this.addSql(
      `create policy "workspace_invitation_all_policy" on "workspace_invitation" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "workspace_invitation_recipient_select_policy" on "workspace_invitation" for select to "authenticated" using ("email" = (select lower("recipient"."email") from "user" as "recipient" where "recipient"."id" = nullif(current_setting('app.auth.user.id', true), '')::uuid));`,
    );

    this.addSql(
      `alter table "workspace_member" add constraint "workspace_member_user_id_foreign" foreign key ("user_id") references "user" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_member" add constraint "workspace_member_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_member" add constraint "workspace_member_type_check" check ("type" in ('USER', 'SERVICE_ACCOUNT'));`,
    );
    this.addSql(
      `alter table "workspace_member" add constraint "workspace_member_status_check" check ("status" in ('ACTIVE', 'DISABLED'));`,
    );
    this.addSql(
      `create or replace function "workspace_member_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "workspace_member" for each ROW execute function "workspace_member_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "workspace_member" enable row level security;`);
    this.addSql(
      `create policy "workspace_member_select_policy" on "workspace_member" for select to "authenticated" using ("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "workspace_member_all_policy" on "workspace_member" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "workspace_custom_view" add constraint "workspace_custom_view_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_custom_view" add constraint "workspace_custom_view_owner_id_foreign" foreign key ("owner_id") references "workspace_member" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "workspace_custom_view_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "workspace_custom_view" for each ROW execute function "workspace_custom_view_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "workspace_custom_view" enable row level security;`,
    );
    this.addSql(
      `create policy "workspace_custom_view_all_policy" on "workspace_custom_view" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "custom_view_visibility" on "workspace_custom_view" as restrictive for select to "authenticated" using ("shared" or ("owner_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid));`,
    );
    this.addSql(
      `create policy "custom_view_owner_on_update" on "workspace_custom_view" as restrictive for update to "authenticated" using ("owner_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid) with check ("owner_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "custom_view_owner_on_delete" on "workspace_custom_view" as restrictive for delete to "authenticated" using ("owner_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "custom_view_owner_on_insert" on "workspace_custom_view" as restrictive for insert to "authenticated" with check ("owner_id" = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "project_label" add constraint "project_label_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project_label" add constraint "project_label_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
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
      `create or replace function "project_label_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_label" for each ROW execute function "project_label_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "project_label_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "project_label" for each ROW execute function "project_label_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "project_label" enable row level security;`);
    this.addSql(
      `create policy "project_label_all_policy" on "project_label" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "project" add constraint "project_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_archived_by_id_foreign" foreign key ("archived_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_trashed_by_id_foreign" foreign key ("trashed_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_workspace_status_foreign" foreign key ("status_id", "workspace_id") references "project_status" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_leader_id_foreign" foreign key ("leader_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project" add constraint "project_priority_check" check (priority between 0 and 3);`,
    );
    this.addSql(
      `create or replace function "project_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project" for each ROW execute function "project_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "project_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "project" for each ROW execute function "project_set_last_modified_by_fn"();`,
    );
    this.addSql(
      `create or replace function "project_set_archived_by_fn"() returns trigger as \$\$ begin if new."archived_at" is null then new."archived_by_id" := null; elsif (tg_op = 'INSERT' or old."archived_at" is null) and new."archived_by_id" is null then new."archived_by_id" := nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_archived_by" BEFORE INSERT OR UPDATE on "project" for each ROW execute function "project_set_archived_by_fn"();`,
    );
    this.addSql(
      `create or replace function "project_set_trashed_by_fn"() returns trigger as \$\$ begin if new."trashed_at" is null then new."trashed_by_id" := null; elsif (tg_op = 'INSERT' or old."trashed_at" is null) and new."trashed_by_id" is null then new."trashed_by_id" := nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_trashed_by" BEFORE INSERT OR UPDATE on "project" for each ROW execute function "project_set_trashed_by_fn"();`,
    );
    this.addSql(`alter table "project" enable row level security;`);
    this.addSql(
      `create policy "project_all_policy" on "project" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "project_history" add constraint "project_history_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_history" add constraint "project_history_source_id_workspace_id_foreign" foreign key ("source_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "project_history" add constraint "project_history_actor_id_foreign" foreign key ("actor_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `create or replace function "project_history_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_history" for each ROW execute function "project_history_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "project_history" enable row level security;`);
    this.addSql(
      `create policy "project_history_all_policy" on "project_history" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "project_comment" add constraint "project_comment_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project_comment" add constraint "project_comment_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "project_comment" add constraint "project_comment_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_comment" add constraint "project_comment_workspace_project_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "project_comment" add constraint "project_comment_parent_id_workspace_id_foreign" foreign key ("parent_id", "workspace_id") references "project_comment" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `create or replace function "project_comment_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_comment" for each ROW execute function "project_comment_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "project_comment_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "project_comment" for each ROW execute function "project_comment_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "project_comment" enable row level security;`);
    this.addSql(
      `create policy "project_comment_all_policy" on "project_comment" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "project_member" add constraint "project_member_project_id_foreign" foreign key ("project_id") references "project" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_member_id_foreign" foreign key ("member_id") references "workspace_member" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_project_id_foreign" foreign key ("project_id") references "project" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_label_id_foreign" foreign key ("label_id") references "project_label" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "issue_label" add constraint "issue_label_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_label" add constraint "issue_label_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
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
    this.addSql(
      `create or replace function "issue_label_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_label" for each ROW execute function "issue_label_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_label_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "issue_label" for each ROW execute function "issue_label_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "issue_label" enable row level security;`);
    this.addSql(
      `create policy "issue_label_all_policy" on "issue_label" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue" add constraint "issue_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_archived_by_id_foreign" foreign key ("archived_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_trashed_by_id_foreign" foreign key ("trashed_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_assignee_id_foreign" foreign key ("assignee_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_cycle_foreign" foreign key ("cycle_id", "workspace_id") references "cycle" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_project_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_status_foreign" foreign key ("status_id", "workspace_id") references "issue_status" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_parent_foreign" foreign key ("parent_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_position_check" check (position ~ '^[!-~]*["-~]\$');`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_sub_issue_position_check" check ((parent_id is null and sub_issue_position is null) or (parent_id is not null and sub_issue_position is not null and sub_issue_position ~ '^[!-~]*["-~]\$'));`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_no_self_parent_check" check (parent_id is null or parent_id <> id);`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_lifecycle_timestamps_check" check (not (completed_at is not null and canceled_at is not null));`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_estimate_check" check (estimate is null or (estimate >= 0 and estimate <= 64));`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_priority_check" check (priority between 0 and 3);`,
    );
    this.addSql(
      `create or replace function "issue_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue" for each ROW execute function "issue_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "issue" for each ROW execute function "issue_set_last_modified_by_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_set_archived_by_fn"() returns trigger as \$\$ begin if new."archived_at" is null then new."archived_by_id" := null; elsif (tg_op = 'INSERT' or old."archived_at" is null) and new."archived_by_id" is null then new."archived_by_id" := nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_archived_by" BEFORE INSERT OR UPDATE on "issue" for each ROW execute function "issue_set_archived_by_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_set_trashed_by_fn"() returns trigger as \$\$ begin if new."trashed_at" is null then new."trashed_by_id" := null; elsif (tg_op = 'INSERT' or old."trashed_at" is null) and new."trashed_by_id" is null then new."trashed_by_id" := nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_trashed_by" BEFORE INSERT OR UPDATE on "issue" for each ROW execute function "issue_set_trashed_by_fn"();`,
    );
    this.addSql(`alter table "issue" enable row level security;`);
    this.addSql(
      `create policy "issue_all_policy" on "issue" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_issue_id_workspace_id_foreign" foreign key ("issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_reviewed_by_id_foreign" foreign key ("reviewed_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_suggested_assignee_id_foreign" foreign key ("suggested_assignee_id") references "workspace_member" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_suggested_project_id_workspace_id_foreign" foreign key ("suggested_project_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_suggested_label_id_workspace_id_foreign" foreign key ("suggested_label_id", "workspace_id") references "issue_label" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_suggested_issue_id_workspace_id_foreign" foreign key ("suggested_issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this
      .addSql(`alter table "issue_suggestion" add constraint "issue_suggestion_target_check" check (
  num_nonnulls(suggested_assignee_id, suggested_project_id, suggested_label_id, suggested_issue_id) = 1 and
  case type
    when 'ASSIGNEE' then suggested_assignee_id is not null
    when 'PROJECT' then suggested_project_id is not null
    when 'LABEL' then suggested_label_id is not null
    else suggested_issue_id is not null and suggested_issue_id <> issue_id
  end);`);
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_score_check" check (score between 0 and 100);`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_type_check" check ("type" in ('ASSIGNEE', 'PROJECT', 'LABEL', 'RELATED_ISSUE', 'SIMILAR_ISSUE'));`,
    );
    this.addSql(
      `alter table "issue_suggestion" add constraint "issue_suggestion_status_check" check ("status" in ('ACTIVE', 'ACCEPTED', 'DISMISSED', 'STALE'));`,
    );
    this.addSql(
      `create or replace function "issue_suggestion_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_suggestion" for each ROW execute function "issue_suggestion_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_suggestion_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "issue_suggestion" for each ROW execute function "issue_suggestion_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "issue_suggestion" enable row level security;`);
    this.addSql(
      `create policy "issue_suggestion_all_policy" on "issue_suggestion" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_workspace_issue_foreign" foreign key ("issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_workspace_related_issue_foreign" foreign key ("related_issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_symmetric_order_check" check (type <> 'RELATED' or issue_id < related_issue_id);`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_distinct_issues_check" check (issue_id <> related_issue_id);`,
    );
    this.addSql(
      `alter table "issue_relation" add constraint "issue_relation_type_check" check ("type" in ('BLOCKS', 'DUPLICATE', 'RELATED'));`,
    );
    this.addSql(
      `create or replace function "issue_relation_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_relation" for each ROW execute function "issue_relation_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_relation_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "issue_relation" for each ROW execute function "issue_relation_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "issue_relation" enable row level security;`);
    this.addSql(
      `create policy "issue_relation_all_policy" on "issue_relation" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_history" add constraint "issue_history_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_history" add constraint "issue_history_source_id_workspace_id_foreign" foreign key ("source_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_history" add constraint "issue_history_actor_id_foreign" foreign key ("actor_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `create or replace function "issue_history_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_history" for each ROW execute function "issue_history_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "issue_history" enable row level security;`);
    this.addSql(
      `create policy "issue_history_all_policy" on "issue_history" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_workspace_issue_foreign" foreign key ("issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_parent_id_workspace_id_foreign" foreign key ("parent_id", "workspace_id") references "issue_comment" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `create or replace function "issue_comment_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_comment" for each ROW execute function "issue_comment_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "issue_comment_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "issue_comment" for each ROW execute function "issue_comment_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "issue_comment" enable row level security;`);
    this.addSql(
      `create policy "issue_comment_all_policy" on "issue_comment" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_issue_id_foreign" foreign key ("issue_id") references "issue" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_label_id_foreign" foreign key ("label_id") references "issue_label" ("id") on update cascade on delete cascade;`,
    );

    this.addSql(
      `alter table "file" add constraint "file_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "file" add constraint "file_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "file" add constraint "file_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "file" add constraint "file_kind_check" check ("kind" in ('workspace'));`,
    );
    this.addSql(
      `alter table "file" add constraint "file_status_check" check ("status" in ('PENDING', 'PROCESSING', 'FAILED', 'READY', 'DELETING'));`,
    );
    this.addSql(
      `create or replace function "file_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "file" for each ROW execute function "file_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "file_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."workspace_id" is not null and new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "file" for each ROW execute function "file_set_last_modified_by_fn"();`,
    );
    this.addSql(
      `create or replace function "file_preserve_owner_fn"() returns trigger as \$\$ begin if new."kind" is distinct from old."kind" or (new."workspace_id" is not null and new."workspace_id" is distinct from old."workspace_id") then raise exception 'File owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "preserve_owner" BEFORE UPDATE on "file" for each ROW execute function "file_preserve_owner_fn"();`,
    );
    this.addSql(`alter table "file" enable row level security;`);
    this.addSql(
      `create policy "file_all_policy" on "file" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "file_update_active_only" on "file" as restrictive for update to "authenticated" using ("status" <> 'DELETING') with check (true);`,
    );
    this.addSql(
      `create policy "file_delete_worker_only" on "file" as restrictive for delete to "authenticated" using (false);`,
    );

    this.addSql(
      `alter table "project_description_files" add constraint "project_description_files_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_description_files" add constraint "project_description_files_file_id_workspace_id_foreign" foreign key ("file_id", "workspace_id") references "file" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "project_description_files" add constraint "project_description_files_project_id_workspace_id_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "project_description_files_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_description_files" for each ROW execute function "project_description_files_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "project_description_files" enable row level security;`,
    );
    this.addSql(
      `create policy "project_description_files_all_policy" on "project_description_files" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "attachment_ready_file" on "project_description_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_description_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `alter table "project_comment_body_files" add constraint "project_comment_body_files_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_comment_body_files" add constraint "project_comment_body_files_file_id_workspace_id_foreign" foreign key ("file_id", "workspace_id") references "file" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "project_comment_body_files" add constraint "project_comment_body_files_comment_id_workspace_id_foreign" foreign key ("comment_id", "workspace_id") references "project_comment" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "project_comment_body_files_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_comment_body_files" for each ROW execute function "project_comment_body_files_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "project_comment_body_files" enable row level security;`,
    );
    this.addSql(
      `create policy "project_comment_body_files_all_policy" on "project_comment_body_files" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "attachment_ready_file" on "project_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_comment_body_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `alter table "project_attachments" add constraint "project_attachments_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_attachments" add constraint "project_attachments_file_id_workspace_id_foreign" foreign key ("file_id", "workspace_id") references "file" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "project_attachments" add constraint "project_attachments_project_id_workspace_id_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "project_attachments_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_attachments" for each ROW execute function "project_attachments_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "project_attachments" enable row level security;`);
    this.addSql(
      `create policy "project_attachments_all_policy" on "project_attachments" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "attachment_ready_file" on "project_attachments" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_attachments"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `alter table "issue_description_files" add constraint "issue_description_files_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_description_files" add constraint "issue_description_files_file_id_workspace_id_foreign" foreign key ("file_id", "workspace_id") references "file" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_description_files" add constraint "issue_description_files_issue_id_workspace_id_foreign" foreign key ("issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "issue_description_files_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_description_files" for each ROW execute function "issue_description_files_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "issue_description_files" enable row level security;`,
    );
    this.addSql(
      `create policy "issue_description_files_all_policy" on "issue_description_files" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "attachment_ready_file" on "issue_description_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_description_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `alter table "issue_comment_body_files" add constraint "issue_comment_body_files_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" add constraint "issue_comment_body_files_file_id_workspace_id_foreign" foreign key ("file_id", "workspace_id") references "file" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" add constraint "issue_comment_body_files_comment_id_workspace_id_foreign" foreign key ("comment_id", "workspace_id") references "issue_comment" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "issue_comment_body_files_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_comment_body_files" for each ROW execute function "issue_comment_body_files_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" enable row level security;`,
    );
    this.addSql(
      `create policy "issue_comment_body_files_all_policy" on "issue_comment_body_files" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "attachment_ready_file" on "issue_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_comment_body_files"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `alter table "issue_attachments" add constraint "issue_attachments_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_attachments" add constraint "issue_attachments_file_id_workspace_id_foreign" foreign key ("file_id", "workspace_id") references "file" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_attachments" add constraint "issue_attachments_issue_id_workspace_id_foreign" foreign key ("issue_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `create or replace function "issue_attachments_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_attachments" for each ROW execute function "issue_attachments_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "issue_attachments" enable row level security;`);
    this.addSql(
      `create policy "issue_attachments_all_policy" on "issue_attachments" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "attachment_ready_file" on "issue_attachments" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "issue_attachments"."file_id" and asset."status" = 'READY' for share of asset));`,
    );

    this.addSql(
      `alter table "api_key" add constraint "api_key_created_by_user_id_foreign" foreign key ("created_by_user_id") references "user" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_last_modified_by_user_id_foreign" foreign key ("last_modified_by_user_id") references "user" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_revoked_by_user_id_foreign" foreign key ("revoked_by_user_id") references "user" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_created_by_workspace_member_id_foreign" foreign key ("created_by_workspace_member_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_last_modified_by_workspace_member_id_foreign" foreign key ("last_modified_by_workspace_member_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_revoked_by_workspace_member_id_foreign" foreign key ("revoked_by_workspace_member_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_member_id_foreign" foreign key ("member_id") references "workspace_member" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_system_account_id_foreign" foreign key ("system_account_id") references "system_account" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_last_modified_by_check" check ("last_modified_at" is not null or ("last_modified_by_user_id" is null and "last_modified_by_workspace_member_id" is null));`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_revoked_by_check" check ("revoked_at" is not null or ("revoked_by_user_id" is null and "revoked_by_workspace_member_id" is null));`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_owner_check" check (num_nonnulls("user_id", "member_id", "system_account_id") = 1 and (("kind" = 'user' and "user_id" is not null) or ("kind" = 'workspace_member' and "member_id" is not null) or ("kind" = 'system_account' and "system_account_id" is not null)));`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_actor_scope_check" check (("kind" = 'workspace_member' and "created_by_user_id" is null and "last_modified_by_user_id" is null and "revoked_by_user_id" is null) or ("kind" <> 'workspace_member' and "created_by_workspace_member_id" is null and "last_modified_by_workspace_member_id" is null and "revoked_by_workspace_member_id" is null));`,
    );
    this.addSql(
      `alter table "api_key" add constraint "api_key_kind_check" check ("kind" in ('system_account', 'user', 'workspace_member'));`,
    );
    this.addSql(
      `create or replace function "api_key_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "api_key" for each ROW execute function "api_key_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "api_key" enable row level security;`);
    this.addSql(
      `create policy "api_key_all_policy" on "api_key" to "authenticated" using ((("kind" = 'user' AND "user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid) OR ("kind" = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = "member_id" AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid)))) with check ((("kind" = 'user' AND "user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid) OR ("kind" = 'workspace_member' AND nullif(current_setting('app.auth.workspace_member.id', true), '') IS NOT NULL AND EXISTS (SELECT 1 FROM "workspace_member" WHERE "workspace_member"."id" = "member_id" AND "workspace_member"."workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid))));`,
    );

    this.addSql(
      `alter table "agent_skill" add constraint "agent_skill_created_by_id_foreign" foreign key ("created_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "agent_skill" add constraint "agent_skill_last_modified_by_id_foreign" foreign key ("last_modified_by_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "agent_skill" add constraint "agent_skill_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "agent_skill" add constraint "agent_skill_member_id_foreign" foreign key ("member_id") references "workspace_member" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "agent_skill_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "agent_skill" for each ROW execute function "agent_skill_set_updated_at_fn"();`,
    );
    this.addSql(
      `create or replace function "agent_skill_set_last_modified_by_fn"() returns trigger as \$\$ begin if new."last_modified_at" is not null and (tg_op = 'INSERT' or new."last_modified_at" is distinct from old."last_modified_at") and (tg_op = 'INSERT' and new."last_modified_by_id" is null or tg_op = 'UPDATE' and new."last_modified_by_id" is not distinct from old."last_modified_by_id") then new."last_modified_by_id" := coalesce(nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid, new."last_modified_by_id"); end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_last_modified_by" BEFORE INSERT OR UPDATE on "agent_skill" for each ROW execute function "agent_skill_set_last_modified_by_fn"();`,
    );
    this.addSql(`alter table "agent_skill" enable row level security;`);
    this.addSql(
      `create policy "agent_skill_all_policy" on "agent_skill" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "agent_skill_member_scope" on "agent_skill" as restrictive to "authenticated" using (member_id is null or (member_id = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid and exists (select 1 from public.workspace_member where workspace_member.id = agent_skill.member_id and workspace_member.workspace_id = agent_skill.workspace_id))) with check (member_id is null or (member_id = nullif(current_setting('app.auth.workspace_member.id', true), '')::uuid and exists (select 1 from public.workspace_member where workspace_member.id = agent_skill.member_id and workspace_member.workspace_id = agent_skill.workspace_id)));`,
    );

    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_default_issue_status_foreign" foreign key ("default_issue_status_id", "workspace_id") references "issue_status" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_cycle_schedule_check" check (cycle_duration between 1 and 8 and cycle_cooldown_time between 0 and 3 and cycle_start_day between 0 and 6 and upcoming_cycle_count in (1, 2, 3, 4, 6, 8, 10, 12, 15));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_default_issue_estimate_check" check (default_issue_estimate in (0,1));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_assignee_mode_check" check ("triage_intelligence_assignee_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_project_mode_check" check ("triage_intelligence_project_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_label_mode_check" check ("triage_intelligence_label_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_related_issue_mode_check" check ("triage_intelligence_related_issue_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_triage_intelligence_similar_issue_mode_check" check ("triage_intelligence_similar_issue_mode" in ('DISABLED', 'SUGGEST', 'AUTO_APPLY'));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_issue_estimation_type_check" check ("issue_estimation_type" in ('NOT_USED', 'LINEAR', 'FIBONACCI', 'EXPONENTIAL', 'T_SHIRT'));`,
    );
    this.addSql(
      `create or replace function "workspace_settings_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "workspace_settings" for each ROW execute function "workspace_settings_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "workspace_settings" enable row level security;`);
    this.addSql(
      `create policy "workspace_settings_all_policy" on "workspace_settings" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "oauth_client_resource" drop constraint "oauth_client_resource_resource_id_foreign";`,
    );
    this.addSql(
      `alter table "system_account" drop constraint "system_account_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "session" drop constraint "session_user_id_foreign";`,
    );
    this.addSql(
      `alter table "session" drop constraint "session_impersonated_by_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_client" drop constraint "oauth_client_user_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" drop constraint "oauth_refresh_token_user_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_consent" drop constraint "oauth_consent_user_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_access_token" drop constraint "oauth_access_token_user_id_foreign";`,
    );
    this.addSql(
      `alter table "account" drop constraint "account_user_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_invitation" drop constraint "workspace_invitation_inviter_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_member" drop constraint "workspace_member_user_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_created_by_user_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_last_modified_by_user_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_revoked_by_user_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_user_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_system_account_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" drop constraint "oauth_refresh_token_session_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_access_token" drop constraint "oauth_access_token_session_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_refresh_token" drop constraint "oauth_refresh_token_client_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_consent" drop constraint "oauth_consent_client_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_client_resource" drop constraint "oauth_client_resource_client_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_access_token" drop constraint "oauth_access_token_client_id_foreign";`,
    );
    this.addSql(
      `alter table "oauth_access_token" drop constraint "oauth_access_token_refresh_id_foreign";`,
    );
    this.addSql(
      `alter table "project_status" drop constraint "project_status_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_status" drop constraint "issue_status_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_sequence" drop constraint "issue_sequence_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "cycle" drop constraint "cycle_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "custom_field_definition" drop constraint "custom_field_definition_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_memory" drop constraint "agent_memory_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_conversation" drop constraint "agent_conversation_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_message" drop constraint "agent_message_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_invitation" drop constraint "workspace_invitation_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_member" drop constraint "workspace_member_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_custom_view" drop constraint "workspace_custom_view_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_history" drop constraint "project_history_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment" drop constraint "project_comment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_relation" drop constraint "issue_relation_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_history" drop constraint "issue_history_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" drop constraint "issue_comment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "file" drop constraint "file_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_description_files" drop constraint "project_description_files_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment_body_files" drop constraint "project_comment_body_files_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_attachments" drop constraint "project_attachments_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_description_files" drop constraint "issue_description_files_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" drop constraint "issue_comment_body_files_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_attachments" drop constraint "issue_attachments_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_skill" drop constraint "agent_skill_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_workspace_status_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_status_foreign";`,
    );
    this.addSql(
      `alter table "workspace_settings" drop constraint "workspace_settings_default_issue_status_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_cycle_foreign";`,
    );
    this.addSql(
      `alter table "agent_message" drop constraint "agent_message_conversation_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "workspace_custom_view" drop constraint "workspace_custom_view_owner_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_retired_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_archived_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_trashed_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project" drop constraint "project_leader_id_foreign";`,
    );
    this.addSql(
      `alter table "project_history" drop constraint "project_history_actor_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment" drop constraint "project_comment_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment" drop constraint "project_comment_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_member_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_retired_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_archived_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_trashed_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_assignee_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_reviewed_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_suggested_assignee_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_relation" drop constraint "issue_relation_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_relation" drop constraint "issue_relation_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_history" drop constraint "issue_history_actor_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" drop constraint "issue_comment_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" drop constraint "issue_comment_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "file" drop constraint "file_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "file" drop constraint "file_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_created_by_workspace_member_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_last_modified_by_workspace_member_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_revoked_by_workspace_member_id_foreign";`,
    );
    this.addSql(
      `alter table "api_key" drop constraint "api_key_member_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_skill" drop constraint "agent_skill_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_skill" drop constraint "agent_skill_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter table "agent_skill" drop constraint "agent_skill_member_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label" drop constraint "project_label_workspace_parent_foreign";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_label_id_foreign";`,
    );
    this.addSql(
      `alter table "project_history" drop constraint "project_history_source_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment" drop constraint "project_comment_workspace_project_foreign";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_project_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_project_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_project_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_suggested_project_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_description_files" drop constraint "project_description_files_project_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_attachments" drop constraint "project_attachments_project_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment" drop constraint "project_comment_parent_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment_body_files" drop constraint "project_comment_body_files_comment_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label" drop constraint "issue_label_workspace_parent_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_suggested_label_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_label_id_foreign";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_parent_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_issue_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_suggestion" drop constraint "issue_suggestion_suggested_issue_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_relation" drop constraint "issue_relation_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_relation" drop constraint "issue_relation_workspace_related_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_history" drop constraint "issue_history_source_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" drop constraint "issue_comment_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_issue_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_description_files" drop constraint "issue_description_files_issue_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_attachments" drop constraint "issue_attachments_issue_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" drop constraint "issue_comment_parent_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" drop constraint "issue_comment_body_files_comment_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_description_files" drop constraint "project_description_files_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment_body_files" drop constraint "project_comment_body_files_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_attachments" drop constraint "project_attachments_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_description_files" drop constraint "issue_description_files_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" drop constraint "issue_comment_body_files_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_attachments" drop constraint "issue_attachments_file_id_workspace_id_foreign";`,
    );

    this.addSql(`drop trigger if exists "set_updated_at" on "job";`);
    this.addSql(`drop function if exists "job_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "job" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "jwk";`);
    this.addSql(`drop function if exists "jwk_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "jwk" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "oauth_client_assertion";`,
    );
    this.addSql(
      `drop function if exists "oauth_client_assertion_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "oauth_client_assertion" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "oauth_resource";`);
    this.addSql(
      `drop function if exists "oauth_resource_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "oauth_resource" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "user";`);
    this.addSql(`drop function if exists "user_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "user" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "system_account";`);
    this.addSql(
      `drop function if exists "system_account_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "system_account" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "session";`);
    this.addSql(`drop function if exists "session_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "session" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "oauth_client";`);
    this.addSql(`drop function if exists "oauth_client_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "oauth_client" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "oauth_refresh_token";`,
    );
    this.addSql(
      `drop function if exists "oauth_refresh_token_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "oauth_refresh_token" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "oauth_consent";`);
    this.addSql(`drop function if exists "oauth_consent_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "oauth_consent" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "oauth_client_resource";`,
    );
    this.addSql(
      `drop function if exists "oauth_client_resource_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "oauth_client_resource" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "oauth_access_token";`,
    );
    this.addSql(
      `drop function if exists "oauth_access_token_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "oauth_access_token" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "account";`);
    this.addSql(`drop function if exists "account_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "account" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "verification";`);
    this.addSql(`drop function if exists "verification_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "verification" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "workspace";`);
    this.addSql(`drop function if exists "workspace_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "workspace" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "project_status";`);
    this.addSql(
      `drop function if exists "project_status_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_status" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_status";`);
    this.addSql(`drop function if exists "issue_status_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "issue_status" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_sequence";`);
    this.addSql(
      `drop function if exists "issue_sequence_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "issue_sequence" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "cycle";`);
    this.addSql(`drop function if exists "cycle_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "cycle" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "custom_field_definition";`,
    );
    this.addSql(
      `drop function if exists "custom_field_definition_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "custom_field_definition" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "agent_memory";`);
    this.addSql(`drop function if exists "agent_memory_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "agent_memory" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "agent_conversation";`,
    );
    this.addSql(
      `drop function if exists "agent_conversation_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "agent_conversation" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "agent_message";`);
    this.addSql(`drop function if exists "agent_message_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "agent_message" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "workspace_invitation";`,
    );
    this.addSql(
      `drop function if exists "workspace_invitation_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "workspace_invitation" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "workspace_member";`,
    );
    this.addSql(
      `drop function if exists "workspace_member_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "workspace_member" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "workspace_custom_view";`,
    );
    this.addSql(
      `drop function if exists "workspace_custom_view_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "workspace_custom_view" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "project_label";`);
    this.addSql(`drop function if exists "project_label_set_updated_at_fn"();`);
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "project_label";`,
    );
    this.addSql(
      `drop function if exists "project_label_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "project_label" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "project";`);
    this.addSql(`drop function if exists "project_set_updated_at_fn"();`);
    this.addSql(`drop trigger if exists "set_last_modified_by" on "project";`);
    this.addSql(`drop function if exists "project_set_last_modified_by_fn"();`);
    this.addSql(`drop trigger if exists "set_archived_by" on "project";`);
    this.addSql(`drop function if exists "project_set_archived_by_fn"();`);
    this.addSql(`drop trigger if exists "set_trashed_by" on "project";`);
    this.addSql(`drop function if exists "project_set_trashed_by_fn"();`);
    this.addSql(`drop table if exists "project" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_history";`,
    );
    this.addSql(
      `drop function if exists "project_history_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_history" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_comment";`,
    );
    this.addSql(
      `drop function if exists "project_comment_set_updated_at_fn"();`,
    );
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "project_comment";`,
    );
    this.addSql(
      `drop function if exists "project_comment_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "project_comment" cascade;`);
    this.addSql(`drop table if exists "project_member" cascade;`);
    this.addSql(`drop table if exists "project_label_assignment" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_label";`);
    this.addSql(`drop function if exists "issue_label_set_updated_at_fn"();`);
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "issue_label";`,
    );
    this.addSql(
      `drop function if exists "issue_label_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "issue_label" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue";`);
    this.addSql(`drop function if exists "issue_set_updated_at_fn"();`);
    this.addSql(`drop trigger if exists "set_last_modified_by" on "issue";`);
    this.addSql(`drop function if exists "issue_set_last_modified_by_fn"();`);
    this.addSql(`drop trigger if exists "set_archived_by" on "issue";`);
    this.addSql(`drop function if exists "issue_set_archived_by_fn"();`);
    this.addSql(`drop trigger if exists "set_trashed_by" on "issue";`);
    this.addSql(`drop function if exists "issue_set_trashed_by_fn"();`);
    this.addSql(`drop table if exists "issue" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "issue_suggestion";`,
    );
    this.addSql(
      `drop function if exists "issue_suggestion_set_updated_at_fn"();`,
    );
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "issue_suggestion";`,
    );
    this.addSql(
      `drop function if exists "issue_suggestion_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "issue_suggestion" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_relation";`);
    this.addSql(
      `drop function if exists "issue_relation_set_updated_at_fn"();`,
    );
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "issue_relation";`,
    );
    this.addSql(
      `drop function if exists "issue_relation_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "issue_relation" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_history";`);
    this.addSql(`drop function if exists "issue_history_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "issue_history" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_comment";`);
    this.addSql(`drop function if exists "issue_comment_set_updated_at_fn"();`);
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "issue_comment";`,
    );
    this.addSql(
      `drop function if exists "issue_comment_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "issue_comment" cascade;`);
    this.addSql(`drop table if exists "issue_label_assignment" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "file";`);
    this.addSql(`drop function if exists "file_set_updated_at_fn"();`);
    this.addSql(`drop trigger if exists "set_last_modified_by" on "file";`);
    this.addSql(`drop function if exists "file_set_last_modified_by_fn"();`);
    this.addSql(`drop trigger if exists "preserve_owner" on "file";`);
    this.addSql(`drop function if exists "file_preserve_owner_fn"();`);
    this.addSql(`drop table if exists "file" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_description_files";`,
    );
    this.addSql(
      `drop function if exists "project_description_files_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_description_files" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_comment_body_files";`,
    );
    this.addSql(
      `drop function if exists "project_comment_body_files_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_comment_body_files" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_attachments";`,
    );
    this.addSql(
      `drop function if exists "project_attachments_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_attachments" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "issue_description_files";`,
    );
    this.addSql(
      `drop function if exists "issue_description_files_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "issue_description_files" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "issue_comment_body_files";`,
    );
    this.addSql(
      `drop function if exists "issue_comment_body_files_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "issue_comment_body_files" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "issue_attachments";`,
    );
    this.addSql(
      `drop function if exists "issue_attachments_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "issue_attachments" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "api_key";`);
    this.addSql(`drop function if exists "api_key_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "api_key" cascade;`);
    this.addSql(`drop trigger if exists "set_updated_at" on "agent_skill";`);
    this.addSql(`drop function if exists "agent_skill_set_updated_at_fn"();`);
    this.addSql(
      `drop trigger if exists "set_last_modified_by" on "agent_skill";`,
    );
    this.addSql(
      `drop function if exists "agent_skill_set_last_modified_by_fn"();`,
    );
    this.addSql(`drop table if exists "agent_skill" cascade;`);
    this.addSql(
      `drop trigger if exists "set_updated_at" on "workspace_settings";`,
    );
    this.addSql(
      `drop function if exists "workspace_settings_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "workspace_settings" cascade;`);
  }
}
