import { Migration } from '@mikro-orm/migrations';

export class Migration00000000000000 extends Migration {
  override name = 'Migration00000000000000';

  override up(): void | Promise<void> {
    this.addSql(
      `do \$\$ begin if not exists (select from pg_roles where rolname = 'anonymous') then create role anonymous nologin noinherit; end if; exception when duplicate_object then null; end \$\$;`,
    );
    this.addSql(
      `do \$\$ begin if current_setting('is_superuser') = 'on' or not pg_has_role(current_user, 'anonymous', case when current_setting('server_version_num')::int >= 160000 then 'SET' else 'MEMBER' end) then grant anonymous to current_user; end if; end \$\$;`,
    );
    this.addSql(
      `do \$\$ begin if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if; exception when duplicate_object then null; end \$\$;`,
    );
    this.addSql(
      `do \$\$ begin if current_setting('is_superuser') = 'on' or not pg_has_role(current_user, 'authenticated', case when current_setting('server_version_num')::int >= 160000 then 'SET' else 'MEMBER' end) then grant authenticated to current_user; end if; end \$\$;`,
    );
    this.addSql(
      `do \$\$ declare target_schema text := coalesce(current_schema(), 'public'); begin execute format('grant usage on schema %I to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on tables to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on functions to anonymous, authenticated', target_schema); execute format('alter default privileges in schema %I grant all on sequences to anonymous, authenticated', target_schema); end \$\$;`,
    );
  }

  override down(): void | Promise<void> {}
}
