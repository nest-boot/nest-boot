import { Migration } from '@mikro-orm/migrations';

export class Migration20261230080338 extends Migration {
  override name = 'Migration20261230080338';

  override up(): void | Promise<void> {
    this.addSql(`drop index "job_created_at_id_index";`);
    this.addSql(`drop index "job_data_userId_created_at_id_index";`);
    this.addSql(`drop index "job_data_workspaceId_created_at_id_index";`);
    this.addSql(
      `create index "job_system_created_id" on "job" ("created_at", "id") where "data"->'__REQUEST_CONTEXT__'->'auth'->>'userId' is null and "data"->'__REQUEST_CONTEXT__'->'auth'->>'workspaceId' is null;`,
    );
    this.addSql(
      `create index "job_auth_workspace_created_id" on "job" (("data"->'__REQUEST_CONTEXT__'->'auth'->>'workspaceId'), created_at, id);`,
    );
    this.addSql(
      `create index "job_auth_user_created_id" on "job" (("data"->'__REQUEST_CONTEXT__'->'auth'->>'userId'), created_at, id);`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "job_system_created_id";`);
    this.addSql(`drop index "job_auth_workspace_created_id";`);
    this.addSql(`drop index "job_auth_user_created_id";`);
    this.addSql(
      `create index "job_created_at_id_index" on "job" ("created_at", "id") where "data"->>'userId' is null and "data"->>'workspaceId' is null;`,
    );
    this.addSql(
      `create index "job_data_userId_created_at_id_index" on "job" (("data"->>'userId'), created_at, id);`,
    );
    this.addSql(
      `create index "job_data_workspaceId_created_at_id_index" on "job" (("data"->>'workspaceId'), created_at, id);`,
    );
  }
}
