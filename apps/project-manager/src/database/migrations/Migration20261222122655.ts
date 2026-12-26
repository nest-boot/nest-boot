import { Migration } from '@mikro-orm/migrations';

export class Migration20261222122655 extends Migration {
  override name = 'Migration20261222122655';

  override up(): void {
    // Keep existing issue discussions, attachment links and access policies in place.
    this.addSql(`alter table "comment" rename to "issue_comment";`);
    this.addSql(
      `alter table "issue_comment" rename constraint "comment_pkey" to "issue_comment_pkey";`,
    );
    this.addSql(
      `alter table "issue_comment" rename constraint "comment_workspace_id_id_unique" to "issue_comment_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "issue_comment" rename constraint "comment_workspace_id_foreign" to "issue_comment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" rename constraint "comment_workspace_issue_foreign" to "issue_comment_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" rename constraint "comment_created_by_id_foreign" to "issue_comment_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment" rename constraint "comment_last_modified_by_id_foreign" to "issue_comment_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter index "comment_searchable_body_index" rename to "issue_comment_searchable_body_index";`,
    );
    this.addSql(
      `alter policy "comment_all_policy" on "issue_comment" rename to "issue_comment_all_policy";`,
    );
    this.addSql(
      `alter function "comment_set_updated_at_fn"() rename to "issue_comment_set_updated_at_fn";`,
    );
    this.addSql(
      `alter function "comment_set_last_modified_by_fn"() rename to "issue_comment_set_last_modified_by_fn";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename to "issue_comment_body_files";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename constraint "comment_body_files_pkey" to "issue_comment_body_files_pkey";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename constraint "comment_body_files_workspace_id_id_unique" to "issue_comment_body_files_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename constraint "comment_body_files_workspace_id_foreign" to "issue_comment_body_files_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename constraint "comment_body_files_comment_id_workspace_id_file_id_unique" to "issue_comment_body_files_comment_id_workspace_id_file_id_unique";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename constraint "comment_body_files_file_id_workspace_id_foreign" to "issue_comment_body_files_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename constraint "comment_body_files_comment_id_workspace_id_foreign" to "issue_comment_body_files_comment_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter index "comment_body_files_file_id_workspace_id_index" rename to "issue_comment_body_files_file_id_workspace_id_index";`,
    );
    this.addSql(
      `alter policy "comment_body_files_all_policy" on "issue_comment_body_files" rename to "issue_comment_body_files_all_policy";`,
    );
    this.addSql(
      `alter function "comment_body_files_set_updated_at_fn"() rename to "issue_comment_body_files_set_updated_at_fn";`,
    );
    this.addSql(`drop index "comment_issue_id_workspace_id_created_at_index";`);
    this.addSql(
      `alter table "issue_comment" add column "parent_id" uuid null;`,
    );
    this.addSql(
      `create index "issue_comment_issue_id_workspace_id_parent_id_created_at_index" on "issue_comment" ("issue_id", "workspace_id", "parent_id", "created_at");`,
    );
    this.addSql(
      `alter table "issue_comment" add constraint "issue_comment_parent_id_workspace_id_foreign" foreign key ("parent_id", "workspace_id") references "issue_comment" ("id", "workspace_id") on update no action on delete no action;`,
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
      `create policy "attachment_ready_file" on "project_comment_body_files" as restrictive to "authenticated" using (true) with check (exists (select 1 from "public"."file" as asset where asset."id" = "project_comment_body_files"."file_id" and asset."status" = 'ready' for share of asset));`,
    );
  }

  override down(): void {
    this.addSql(
      `alter table "project_comment" drop constraint "project_comment_parent_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "project_comment_body_files" drop constraint "project_comment_body_files_comment_id_workspace_id_foreign";`,
    );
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
    this.addSql(
      `drop trigger if exists "set_updated_at" on "project_comment_body_files";`,
    );
    this.addSql(
      `drop function if exists "project_comment_body_files_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "project_comment_body_files" cascade;`);

    this.addSql(`alter table "issue_comment" drop column "parent_id";`);
    this.addSql(`alter table "issue_comment" rename to "comment";`);
    this.addSql(
      `alter table "comment" rename constraint "issue_comment_pkey" to "comment_pkey";`,
    );
    this.addSql(
      `alter table "comment" rename constraint "issue_comment_workspace_id_id_unique" to "comment_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "comment" rename constraint "issue_comment_workspace_id_foreign" to "comment_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "comment" rename constraint "issue_comment_workspace_issue_foreign" to "comment_workspace_issue_foreign";`,
    );
    this.addSql(
      `alter table "comment" rename constraint "issue_comment_created_by_id_foreign" to "comment_created_by_id_foreign";`,
    );
    this.addSql(
      `alter table "comment" rename constraint "issue_comment_last_modified_by_id_foreign" to "comment_last_modified_by_id_foreign";`,
    );
    this.addSql(
      `alter index "issue_comment_searchable_body_index" rename to "comment_searchable_body_index";`,
    );
    this.addSql(
      `alter policy "issue_comment_all_policy" on "comment" rename to "comment_all_policy";`,
    );
    this.addSql(
      `alter function "issue_comment_set_updated_at_fn"() rename to "comment_set_updated_at_fn";`,
    );
    this.addSql(
      `alter function "issue_comment_set_last_modified_by_fn"() rename to "comment_set_last_modified_by_fn";`,
    );
    this.addSql(
      `alter table "issue_comment_body_files" rename to "comment_body_files";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename constraint "issue_comment_body_files_pkey" to "comment_body_files_pkey";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename constraint "issue_comment_body_files_workspace_id_id_unique" to "comment_body_files_workspace_id_id_unique";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename constraint "issue_comment_body_files_workspace_id_foreign" to "comment_body_files_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename constraint "issue_comment_body_files_comment_id_workspace_id_file_id_unique" to "comment_body_files_comment_id_workspace_id_file_id_unique";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename constraint "issue_comment_body_files_file_id_workspace_id_foreign" to "comment_body_files_file_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter table "comment_body_files" rename constraint "issue_comment_body_files_comment_id_workspace_id_foreign" to "comment_body_files_comment_id_workspace_id_foreign";`,
    );
    this.addSql(
      `alter index "issue_comment_body_files_file_id_workspace_id_index" rename to "comment_body_files_file_id_workspace_id_index";`,
    );
    this.addSql(
      `alter policy "issue_comment_body_files_all_policy" on "comment_body_files" rename to "comment_body_files_all_policy";`,
    );
    this.addSql(
      `alter function "issue_comment_body_files_set_updated_at_fn"() rename to "comment_body_files_set_updated_at_fn";`,
    );
    this.addSql(
      `create index "comment_issue_id_workspace_id_created_at_index" on "comment" ("issue_id", "workspace_id", "created_at");`,
    );
  }
}
