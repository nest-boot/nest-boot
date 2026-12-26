import { Migration } from '@mikro-orm/migrations';

export class Migration20261226022000 extends Migration {
  override name = 'Migration20261226022000';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "workspace_settings" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "workspace_id" uuid not null default (NULLIF(current_setting('app.auth.workspace.id'::text, true), ''::text))::uuid, "issue_estimation_type" text not null default 'NOT_USED', "issue_estimation_allow_zero" boolean not null default false, "issue_estimation_extended" boolean not null default false, "default_issue_estimate" int not null default 1, "cycles_enabled" boolean not null default false, "cycle_duration" int not null default 2, "cycle_cooldown_time" int not null default 0, "cycle_start_day" int not null default 1, "upcoming_cycle_count" int not null default 2, "cycle_issue_auto_assign_started" boolean not null default true, "cycle_issue_auto_assign_completed" boolean not null default true, "cycle_lock_to_active" boolean not null default false, primary key ("id"));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_workspace_id_id_unique" unique ("workspace_id", "id");`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_workspace_id_unique" unique ("workspace_id");`,
    );

    this.addSql(`alter table "cycle" drop constraint "cycle_duration_check";`);
    this.addSql(
      `alter table "cycle" add "name" varchar(120) null, add "description" text null, add "archived_at" timestamptz(3) null, add "started_at" timestamptz(3) null;`,
    );
    this.addSql(
      `alter table "cycle" add constraint "cycle_duration_check" check (end_date >= start_date and duration_weeks between 1 and 8);`,
    );

    this.addSql(`alter table "issue" drop constraint "issue_estimate_check";`);
    this.addSql(
      `alter table "issue" drop constraint "issue_lifecycle_timestamps_check";`,
    );
    this.addSql(`alter table "issue" add "trash_source_id" uuid null;`);
    this.addSql(
      `alter table "issue" add constraint "issue_estimate_check" check (estimate is null or (estimate >= 0 and estimate <= 64));`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_lifecycle_timestamps_check" check (not (completed_at is not null and canceled_at is not null));`,
    );

    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_workspace_id_foreign" foreign key ("workspace_id") references "workspace" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_cycle_schedule_check" check (cycle_duration between 1 and 8 and cycle_cooldown_time between 0 and 3 and cycle_start_day between 0 and 6 and upcoming_cycle_count in (1, 2, 3, 4, 6, 8, 10, 12, 15));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_default_issue_estimate_check" check (default_issue_estimate in (0,1));`,
    );
    this.addSql(
      `alter table "workspace_settings" add constraint "workspace_settings_issue_estimation_type_check" check ("issue_estimation_type" in ('NOT_USED', 'LINEAR', 'FIBONACCI', 'EXPONENTIAL', 'T_SHIRT'));`,
    );
    this.addSql(
      `create or replace function "workspace_settings_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "workspace_settings" for each ROW execute function "workspace_settings_set_updated_at_fn"();`,
    );
    this.addSql(`alter table "workspace_settings" enable row level security;`);
    this.addSql(
      `create policy "workspace_settings_all_policy" on "workspace_settings" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(
      `drop trigger if exists "set_updated_at" on "workspace_settings";`,
    );
    this.addSql(
      `drop function if exists "workspace_settings_set_updated_at_fn"();`,
    );
    this.addSql(`drop table if exists "workspace_settings" cascade;`);

    this.addSql(`alter table "cycle" drop constraint "cycle_duration_check";`);
    this.addSql(
      `alter table "cycle" drop column "name", drop column "description", drop column "archived_at", drop column "started_at";`,
    );
    this.addSql(
      `alter table "cycle" add constraint "cycle_duration_check" check (end_date = start_date + (duration_weeks * 7 - 1) and duration_weeks between 1 and 8);`,
    );

    this.addSql(
      `alter table "issue" drop constraint "issue_lifecycle_timestamps_check";`,
    );
    this.addSql(`alter table "issue" drop constraint "issue_estimate_check";`);
    this.addSql(`alter table "issue" drop column "trash_source_id";`);
    this.addSql(
      `alter table "issue" add constraint "issue_lifecycle_timestamps_check" check (not (completed_at is not null and canceled_at is not null) and (completed_at is null or started_at is not null));`,
    );
    this.addSql(
      `alter table "issue" add constraint "issue_estimate_check" check (estimate is null or (estimate >= 1 and estimate <= 100));`,
    );
  }
}
