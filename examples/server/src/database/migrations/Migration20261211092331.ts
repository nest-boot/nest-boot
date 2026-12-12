import { Migration } from '@mikro-orm/migrations';

export class Migration20261211092331 extends Migration {
  override name = 'Migration20261211092331';

  override up(): void | Promise<void> {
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
      `create or replace function "workspace_custom_view_set_workspace_fn"() returns trigger as \$\$ begin if new."workspace_id" is null then new."workspace_id" := nullif(current_setting('app.auth.workspace.id', true), '')::uuid; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_workspace" BEFORE INSERT on "workspace_custom_view" for each ROW execute function "workspace_custom_view_set_workspace_fn"();`,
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
  }

  override down(): void | Promise<void> {
    this.addSql(
      `drop trigger if exists "set_updated_at" on "workspace_custom_view";`,
    );
    this.addSql(
      `drop function if exists "workspace_custom_view_set_updated_at_fn"();`,
    );
    this.addSql(
      `drop trigger if exists "set_workspace" on "workspace_custom_view";`,
    );
    this.addSql(
      `drop function if exists "workspace_custom_view_set_workspace_fn"();`,
    );
    this.addSql(`drop table if exists "workspace_custom_view" cascade;`);
  }
}
