import { Migration } from '@mikro-orm/migrations';

export class Migration20261215024256 extends Migration {
  override name = 'Migration20261215024256';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "oauth_client_assertion" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "expires_at" timestamptz not null, "digest" text not null, primary key ("id"));`,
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
      `create table "oauth_refresh_token" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "token" text not null, "client_id" text not null, "session_id" uuid null, "user_id" uuid not null, "reference_id" text null, "authorization_code_id" text null, "resources" text[] null, "requested_user_info_claims" text[] null, "expires_at" timestamptz not null, "revoked" timestamptz null, "rotated_at" timestamptz null, "rotation_replay_response" text null, "rotation_replay_expires_at" timestamptz null, "auth_time" timestamptz null, "confirmation" jsonb null, "scopes" text[] not null, primary key ("id"));`,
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
      `create table "oauth_access_token" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "token" text not null, "client_id" text not null, "session_id" uuid null, "user_id" uuid null, "reference_id" text null, "authorization_code_id" text null, "resources" text[] null, "requested_user_info_claims" text[] null, "refresh_id" uuid null, "expires_at" timestamptz not null, "revoked" timestamptz null, "confirmation" jsonb null, "scopes" text[] not null, primary key ("id"));`,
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
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "oauth_client_resource" drop constraint "oauth_client_resource_resource_id_foreign";`,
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
  }
}
