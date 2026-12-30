import { Migration } from '@mikro-orm/migrations';

export class Migration20261230121419 extends Migration {
  override name = 'Migration20261230121419';

  override up(): void | Promise<void> {
    this.addSql(`drop index "job_auth_user_created_id";`);
    this.addSql(`drop index "job_auth_workspace_created_id";`);
    this.addSql(`drop index "job_system_created_id";`);
    this.addSql(
      `create index "job_auth_user_created_id" on "job" (("headers"->>'auth-user-id'), created_at, id);`,
    );
    this.addSql(
      `create index "job_auth_workspace_created_id" on "job" (("headers"->>'auth-workspace-id'), created_at, id);`,
    );
    this.addSql(
      `create index "job_system_created_id" on "job" ("created_at", "id") where "headers"->>'auth-user-id' is null and "headers"->>'auth-workspace-id' is null;`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "job_system_created_id";`);
    this.addSql(`drop index "job_auth_workspace_created_id";`);
    this.addSql(`drop index "job_auth_user_created_id";`);
    this.addSql(
      `create index "job_system_created_id" on "job" ("created_at", "id") where "headers"->'auth'->>'userId' is null and "headers"->'auth'->>'workspaceId' is null;`,
    );
    this.addSql(
      `create index "job_auth_workspace_created_id" on "job" (("headers"->'auth'->>'workspaceId'), created_at, id);`,
    );
    this.addSql(
      `create index "job_auth_user_created_id" on "job" (("headers"->'auth'->>'userId'), created_at, id);`,
    );
  }
}
