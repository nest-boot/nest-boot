import { Migration } from '@mikro-orm/migrations';

export class Migration20261222082531 extends Migration {
  override name = 'Migration20261222082531';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "project_member" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "project_id" uuid not null, "member_id" uuid not null, primary key ("id"));`,
    );
    this.addSql(
      `create index "project_member_member_id_workspace_id_index" on "project_member" ("member_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_project_id_workspace_id_member_id_unique" unique ("project_id", "workspace_id", "member_id");`,
    );

    this.addSql(`alter table "project" add "leader_id" uuid null;`);
    this.addSql(
      `alter table "project" add constraint "project_leader_id_foreign" foreign key ("leader_id") references "workspace_member" ("id") on delete set null;`,
    );
    this.addSql(
      `create index "project_workspace_id_leader_id_index" on "project" ("workspace_id", "leader_id");`,
    );

    this.addSql(`alter table "project_history" add "leader_id" uuid null;`);

    this.addSql(
      `alter table "project_member" add constraint "project_member_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_workspace_project_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on update no action on delete cascade;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_member_id_foreign" foreign key ("member_id") references "workspace_member" ("id") on delete cascade;`,
    );
    this.addSql(
      `create or replace function "project_member_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_member" for each ROW execute function "project_member_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "project_member" enable row level security;`);
    this.addSql(
      `create policy "project_member_all_policy" on "project_member" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop trigger if exists "set_updated_at" on "project_member";`);
    this.addSql(
      `drop function if exists "project_member_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_member" cascade;`);

    this.addSql(
      `alter table "project" drop constraint "project_leader_id_foreign";`,
    );

    this.addSql(`drop index "project_workspace_id_leader_id_index";`);
    this.addSql(`alter table "project" drop column "leader_id";`);

    this.addSql(`alter table "project_history" drop column "leader_id";`);
  }
}
