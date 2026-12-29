import { Migration } from '@mikro-orm/migrations';

export class Migration20261229170611 extends Migration {
  override name = 'Migration20261229170611';

  override up(): void | Promise<void> {
    this.addSql(
      `create table "job" ("id" uuid not null, "created_at" timestamptz(3) not null default statement_timestamp(), "updated_at" timestamptz(3) not null default statement_timestamp(), "queue" text not null, "job_id" text not null, "name" text not null, "data" jsonb not null default '{}', "status" text not null, "progress" jsonb null, "return_value" jsonb null, "failed_reason" text null, "started_at" timestamptz(3) null, "finished_at" timestamptz(3) null, "last_event_ms" bigint not null default '0', "last_event_seq" bigint not null default '0', primary key ("id"));`,
    );
    this.addSql(
      `create index "job_created_at_id_index" on "job" ("created_at", "id") where "data"->>'userId' is null and "data"->>'workspaceId' is null;`,
    );
    this.addSql(
      `create index "job_data_workspaceId_created_at_id_index" on "job" (("data"->>'workspaceId'), created_at, id);`,
    );
    this.addSql(
      `create index "job_data_userId_created_at_id_index" on "job" (("data"->>'userId'), created_at, id);`,
    );
    this.addSql(
      `alter table "job" add constraint "job_queue_job_id_unique" unique ("queue", "job_id");`,
    );

    this.addSql(
      `alter table "job" add constraint "job_status_check" check ("status" in ('prioritized', 'unknown', 'waiting', 'active', 'completed', 'failed', 'delayed', 'waiting-children'));`,
    );
    this.addSql(
      `create or replace function "job_set_updated_at_fn"() returns trigger as \$\$ begin new."updated_at" := statement_timestamp(); return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "set_updated_at" BEFORE UPDATE on "job" for each ROW execute function "job_set_updated_at_fn"();`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop trigger if exists "set_updated_at" on "job";`);
    this.addSql(`drop function if exists "job_set_updated_at_fn"();`);
    this.addSql(`drop table if exists "job" cascade;`);
  }
}
