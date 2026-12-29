import { Migration } from '@mikro-orm/migrations';

// The bootstrap grants table privileges by default. History is append-only
// for request roles, including when installing from a new schema baseline.
export class Migration20261229084900 extends Migration {
  override name = 'Migration20261229084900';

  override up(): void {
    this.addSql(
      'revoke update, delete, truncate on table "issue_history", "project_history" from anonymous, authenticated;',
    );
  }

  override down(): void {
    this.addSql(
      'grant update, delete, truncate on table "issue_history", "project_history" to anonymous, authenticated;',
    );
  }
}
