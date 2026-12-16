import { Migration } from '@mikro-orm/migrations';

export class Migration00000000000000 extends Migration {
  override name = 'Migration00000000000000';

  override up(): void | Promise<void> {
    this.addSql(
      `do \$\$ begin create role anonymous nologin noinherit; exception when duplicate_object then null; end \$\$;`,
    );
    this.addSql(
      `do \$\$ begin create role authenticated nologin noinherit; exception when duplicate_object then null; end \$\$;`,
    );
    this.addSql(`grant anonymous, authenticated to current_user;`);
    this.addSql(
      `do \$\$ declare target_schema text := coalesce(current_schema(), 'public'); begin execute format('grant usage on schema %I to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on tables to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on functions to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on sequences to anonymous, authenticated', target_schema); end \$\$;`,
    );
  }

  override down(): void | Promise<void> {}
}
