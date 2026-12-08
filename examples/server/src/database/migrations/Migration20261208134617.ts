import { Migration } from '@mikro-orm/migrations';

export class Migration20261208134617 extends Migration {
  override name = 'Migration20261208134617';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "issue_relation" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null, "type" text not null, "issue_id" uuid not null, "related_issue_id" uuid not null, primary key ("id"));`,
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
      `alter table "issue" add "parent_id" uuid null, add "sub_issue_position" text collate "C" null;`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_workspace_parent_foreign" foreign key ("parent_id", "workspace_id") references "issue" ("id", "workspace_id") on update no action on delete no action;`,
    );
    this.addSql(
      `create index "issue_parent_id_workspace_id_index" on "issue" ("parent_id", "workspace_id");`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_parent_id_workspace_id_sub_issue_position_unique" unique ("parent_id", "workspace_id", "sub_issue_position");`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_sub_issue_position_check" check ((parent_id is null and sub_issue_position is null) or (parent_id is not null and sub_issue_position is not null and sub_issue_position ~ '^[!-~]*["-~]\$'));`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_no_self_parent_check" check (parent_id is null or parent_id <> id);`,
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
    this.addSql(
      `create or replace function "issue_relation_set_workspace_fn"() returns trigger as \$\$ begin if new."workspace_id" is null then new."workspace_id" := nullif(current_setting('app.auth.workspace.id', true), '')::uuid; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_workspace" BEFORE INSERT on "issue_relation" for each ROW execute function "issue_relation_set_workspace_fn"();`,
    );
    this.addSql(`alter table "issue_relation" enable row level security;`);
    this.addSql(
      `create policy "issue_relation_all_policy" on "issue_relation" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
  }

  override down(): void | Promise<void> {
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
    this.addSql(`drop trigger if exists "set_workspace" on "issue_relation";`);
    this.addSql(`drop function if exists "issue_relation_set_workspace_fn"();`);
    this.addSql(`drop table if exists "issue_relation" cascade;`);

    this.addSql(
      `alter table "issue" drop constraint "issue_workspace_parent_foreign";`,
    );

    this.addSql(`drop index "issue_parent_id_workspace_id_index";`);
    this.addSql(
      `alter table "issue" drop constraint "issue_parent_id_workspace_id_sub_issue_position_unique";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_sub_issue_position_check";`,
    );
    this.addSql(
      `alter table "issue" drop constraint "issue_no_self_parent_check";`,
    );
    this.addSql(
      `alter table "issue" drop column "parent_id", drop column "sub_issue_position";`,
    );
  }
}
