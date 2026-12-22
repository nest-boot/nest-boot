import { Migration } from '@mikro-orm/migrations';

export class Migration20261222020327 extends Migration {
  override name = 'Migration20261222020327';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "issue_history" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "source_id" uuid not null, "changed_fields" text[] not null, "number" int not null, "title" varchar(240) not null, "description" text null, "priority" int null, "estimate" int null, "due_date" date null, "started_at" timestamptz(3) null, "completed_at" timestamptz(3) null, "canceled_at" timestamptz(3) null, "assignee_id" uuid null, "project_id" uuid null, "status_id" uuid not null, "parent_id" uuid null, "sub_issue_position" text collate "C" null, "custom_fields" jsonb not null, "position" text collate "C" not null, "trashed_at" timestamptz null, "trashed_by_id" uuid null, "archived_at" timestamptz null, "archived_by_id" uuid null, "created_by_id" uuid null, "actor_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, primary key ("id"));`,
    );
    this.addSql(
      `create index "issue_history_workspace_id_source_id_created_at_id_index" on "issue_history" ("workspace_id", "source_id", "created_at" DESC, "id" DESC);`,
    );
    this.addSql(
      `alter table "issue_history" add constraint "issue_history_workspace_id_id_unique" unique ("workspace_id", "id");`,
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
    // The subscriber inserts snapshots. Only foreign key actions should remove or detach them.
    this.addSql(
      `revoke update, delete, truncate on table "issue_history" from anonymous, authenticated;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop trigger if exists "set_updated_at" on "issue_history";`);
    this.addSql(`drop function if exists "issue_history_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "issue_history" cascade;`);
  }
}
