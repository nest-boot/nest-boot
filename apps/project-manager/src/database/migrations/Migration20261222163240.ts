import { Migration } from '@mikro-orm/migrations';

export class Migration20261222163240 extends Migration {
  override name = 'Migration20261222163240';

  override up(): void {
    this.addSql(`drop policy "project_member_all_policy" on "project_member";`);
    this.addSql(
      `alter table "project_member" drop constraint "project_member_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_workspace_project_foreign";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_member_id_foreign";`,
    );

    this.addSql(
      `drop policy "project_label_assignment_all_policy" on "project_label_assignment";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_workspace_label_foreign";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_workspace_project_foreign";`,
    );

    this.addSql(
      `drop policy "issue_label_assignment_all_policy" on "issue_label_assignment";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_workspace_label_foreign";`,
    );

    this.addSql(`drop index "project_member_member_id_workspace_id_index";`);
    this.addSql(
      `alter table "project_member" drop constraint "project_member_project_id_workspace_id_member_id_unique";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_pkey";`,
    );
    this.addSql(`drop trigger if exists "set_updated_at" on "project_member";`);
    this.addSql(
      `drop function if exists "project_member_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "project_member" drop column "created_at", drop column "id", drop column "updated_at", drop column "workspace_id";`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_project_id_foreign" foreign key ("project_id") references "project" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_member_id_foreign" foreign key ("member_id") references "workspace_member" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `create index "project_member_member_id_index" on "project_member" ("member_id");`,
    );
    this.addSql(
      `alter table "project_member" add primary key ("project_id", "member_id");`,
    );
    this.addSql(`alter table "project_member" disable row level security;`);

    this.addSql(
      `drop index "project_label_assignment_label_id_workspace_id_index";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_project_id_workspace_id__41c8d_unique";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_pkey";`,
    );
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_label_assignment";`,
    );
    this.addSql(
      `drop function if exists "project_label_assignment_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop column "created_at", drop column "id", drop column "updated_at", drop column "workspace_id";`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_project_id_foreign" foreign key ("project_id") references "project" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_label_id_foreign" foreign key ("label_id") references "project_label" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `create index "project_label_assignment_label_id_index" on "project_label_assignment" ("label_id");`,
    );
    this.addSql(
      `alter table "project_label_assignment" add primary key ("project_id", "label_id");`,
    );
    this.addSql(
      `alter table "project_label_assignment" disable row level security;`,
    );

    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_issue_id_workspace_id_label_id_unique";`,
    );
    this.addSql(
      `drop index "issue_label_assignment_label_id_workspace_id_index";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_pkey";`,
    );
    this.addSql(
      `drop trigger if exists "set_updated_at" on "issue_label_assignment";`,
    );
    this.addSql(
      `drop function if exists "issue_label_assignment_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop column "created_at", drop column "id", drop column "updated_at", drop column "workspace_id";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_issue_id_foreign" foreign key ("issue_id") references "issue" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_label_id_foreign" foreign key ("label_id") references "issue_label" ("id") on update cascade on delete cascade;`,
    );
    this.addSql(
      `create index "issue_label_assignment_label_id_index" on "issue_label_assignment" ("label_id");`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add primary key ("issue_id", "label_id");`,
    );
    this.addSql(
      `alter table "issue_label_assignment" disable row level security;`,
    );
  }

  override down(): void {
    // Links survive the rollback. Recreate their former surrogate IDs and timestamps.
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_issue_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_label_id_foreign";`,
    );

    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_project_id_foreign";`,
    );
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_label_id_foreign";`,
    );

    this.addSql(
      `alter table "project_member" drop constraint "project_member_project_id_foreign";`,
    );
    this.addSql(
      `alter table "project_member" drop constraint "project_member_member_id_foreign";`,
    );

    this.addSql(`drop index "issue_label_assignment_label_id_index";`);
    this.addSql(
      `alter table "issue_label_assignment" drop constraint "issue_label_assignment_pkey";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add "created_at" timestamptz(3) not null default statement_timestamp(), add "id" uuid not null default gen_random_uuid(), add "updated_at" timestamptz(3) not null default statement_timestamp(), add "workspace_id" uuid default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid;`,
    );
    this.addSql(
      `update "issue_label_assignment" link set "workspace_id" = parent."workspace_id" from "issue" parent where parent."id" = link."issue_id";`,
    );
    this.addSql(
      `alter table "issue_label_assignment" alter "workspace_id" set not null, alter "id" drop default;`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_workspace_issue_foreign" foreign key ("issue_id", "workspace_id") references "issue" ("id", "workspace_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_workspace_label_foreign" foreign key ("label_id", "workspace_id") references "issue_label" ("id", "workspace_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_issue_id_workspace_id_label_id_unique" unique ("issue_id", "workspace_id", "label_id");`,
    );
    this.addSql(
      `create index "issue_label_assignment_label_id_workspace_id_index" on "issue_label_assignment" ("label_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "issue_label_assignment" add constraint "issue_label_assignment_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(`alter table "issue_label_assignment" add primary key ("id");`);
    this.addSql(
      `create or replace function "issue_label_assignment_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "issue_label_assignment" for each ROW execute function "issue_label_assignment_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "issue_label_assignment" enable row level security;`,
    );
    this.addSql(
      `create policy "issue_label_assignment_all_policy" on "issue_label_assignment" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(`drop index "project_label_assignment_label_id_index";`);
    this.addSql(
      `alter table "project_label_assignment" drop constraint "project_label_assignment_pkey";`,
    );
    this.addSql(
      `alter table "project_label_assignment" add "created_at" timestamptz(3) not null default statement_timestamp(), add "id" uuid not null default gen_random_uuid(), add "updated_at" timestamptz(3) not null default statement_timestamp(), add "workspace_id" uuid default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid;`,
    );
    this.addSql(
      `update "project_label_assignment" link set "workspace_id" = parent."workspace_id" from "project" parent where parent."id" = link."project_id";`,
    );
    this.addSql(
      `alter table "project_label_assignment" alter "workspace_id" set not null, alter "id" drop default;`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_workspace_label_foreign" foreign key ("label_id", "workspace_id") references "project_label" ("id", "workspace_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_workspace_project_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on delete cascade;`,
    );
    this.addSql(
      `create index "project_label_assignment_label_id_workspace_id_index" on "project_label_assignment" ("label_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_project_id_workspace_id__41c8d_unique" unique ("project_id", "workspace_id", "label_id");`,
    );
    this.addSql(
      `alter table "project_label_assignment" add constraint "project_label_assignment_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "project_label_assignment" add primary key ("id");`,
    );
    this.addSql(
      `create or replace function "project_label_assignment_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "project_label_assignment" for each ROW execute function "project_label_assignment_set_updated_at_fn"();`,
    );
    this.addSql(
      `alter table "project_label_assignment" enable row level security;`,
    );
    this.addSql(
      `create policy "project_label_assignment_all_policy" on "project_label_assignment" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );

    this.addSql(`drop index "project_member_member_id_index";`);
    this.addSql(
      `alter table "project_member" drop constraint "project_member_pkey";`,
    );
    this.addSql(
      `alter table "project_member" add "created_at" timestamptz(3) not null default statement_timestamp(), add "id" uuid not null default gen_random_uuid(), add "updated_at" timestamptz(3) not null default statement_timestamp(), add "workspace_id" uuid default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid;`,
    );
    this.addSql(
      `update "project_member" link set "workspace_id" = parent."workspace_id" from "project" parent where parent."id" = link."project_id";`,
    );
    this.addSql(
      `alter table "project_member" alter "workspace_id" set not null, alter "id" drop default;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_workspace_project_foreign" foreign key ("project_id", "workspace_id") references "project" ("id", "workspace_id") on delete cascade;`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_member_id_foreign" foreign key ("member_id") references "workspace_member" ("id") on delete cascade;`,
    );
    this.addSql(
      `create index "project_member_member_id_workspace_id_index" on "project_member" ("member_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_project_id_workspace_id_member_id_unique" unique ("project_id", "workspace_id", "member_id");`,
    );
    this.addSql(
      `alter table "project_member" add constraint "project_member_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(`alter table "project_member" add primary key ("id");`);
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
}
