import { Migration } from '@mikro-orm/migrations';

export class Migration20261222083930 extends Migration {
  override name = 'Migration20261222083930';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "cycle" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "number" int not null, "duration_weeks" int not null, "start_date" date not null, "end_date" date not null, "closed_at" timestamptz(3) null, primary key ("id"));`,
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

    this.addSql(`alter table "issue" add "cycle_id" uuid null;`);
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_cycle_foreign" foreign key ("cycle_id", "workspace_id") references "cycle" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `create index "issue_cycle_id_workspace_id_index" on "issue" ("cycle_id", "workspace_id");`,
    );

    this.addSql(`alter table "issue_history" add "cycle_id" uuid null;`);

    this.addSql(
      `alter table "cycle" add constraint "cycle_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "cycle" add constraint "cycle_duration_check" check (end_date = start_date + (duration_weeks * 7 - 1) and duration_weeks between 1 and 8);`,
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
  }

  override down(): void | Promise<void> {
    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_cycle_foreign";`,
    );

    this.addSql(`drop trigger if exists "set_updated_at" on "cycle";`);
    this.addSql(`drop function if exists "cycle_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "cycle" cascade;`);

    this.addSql(`drop index "issue_cycle_id_workspace_id_index";`);
    this.addSql(`alter table "issue" drop column "cycle_id";`);

    this.addSql(`alter table "issue_history" drop column "cycle_id";`);
  }
}
