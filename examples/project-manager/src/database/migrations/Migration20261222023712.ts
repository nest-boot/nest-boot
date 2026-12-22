import { Migration } from '@mikro-orm/migrations';

export class Migration20261222023712 extends Migration {
  override name = 'Migration20261222023712';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "project_history" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "source_id" uuid not null, "changed_fields" text[] not null, "name" text not null, "description" text null, "start_date" date null, "target_date" date null, "priority" int null, "status_id" uuid not null, "custom_fields" jsonb not null, "trashed_at" timestamptz null, "trashed_by_id" uuid null, "archived_at" timestamptz null, "archived_by_id" uuid null, "created_by_id" uuid null, "actor_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_history_workspace_id_source_id_created_at_id_index" on "project_history" ("workspace_id", "source_id", "created_at" DESC, "id" DESC);`,
    );
    this.addSql(
      `alter table "project_history" add constraint "project_history_workspace_id_id_unique" unique ("workspace_id", "id");`,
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
    // Only foreign key actions should remove or detach snapshots.
    this.addSql(
      `revoke update, delete, truncate on table "project_history" from anonymous, authenticated;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_history";`,
    );
    this.addSql(
      `drop function if exists "project_history_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_history" cascade;`);
  }
}
