import { Migration } from '@mikro-orm/migrations';

export class Migration20261226123428 extends Migration {
  override name = 'Migration20261226123428';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "issue_suggestion" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "created_by_id" uuid null default (NULLIF(current_setting('app.auth.workspace_member.id'::text, true), ''::text))::uuid, "last_modified_at" timestamptz null, "last_modified_by_id" uuid null, "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "issue_id" uuid not null, "type" text not null, "score" int not null, "status" text not null default 'ACTIVE', "status_changed_at" timestamptz(3) not null, "dismissal_reason" text null, "suggested_assignee_id" uuid null, "suggested_project_id" uuid null, "suggested_label_id" uuid null, "suggested_issue_id" uuid null, "reasons" jsonb not null, primary key ("id"));`,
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
  }

  override down(): void | Promise<void> {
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
  }
}
