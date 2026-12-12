import { Migration } from '@mikro-orm/migrations';

export class Migration20261212100644 extends Migration {
  override name = 'Migration20261212100644';

  override up(): void | Promise<void> {
    this.addSql(`drop trigger if exists "preserve_owner" on "file";`);
    this.addSql(`drop function if exists "file_preserve_owner_fn"();`);
    this.addSql(
      `alter table "file" add "kind" text not null default 'workspace';`,
    );
    this.addSql(`alter table "file" alter column "kind" drop default;`);
    this.addSql(`create index "file_kind_index" on "file" ("kind");`);
    this.addSql(
      `alter table "file" add constraint "file_kind_check" check ("kind" in ('workspace'));`,
    );
    this.addSql(
      `create or replace function "file_preserve_owner_fn"() returns trigger as \$\$ begin if new."kind" is distinct from old."kind" or (new."workspace_id" is not null and new."workspace_id" is distinct from old."workspace_id") then raise exception 'File owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "preserve_owner" BEFORE UPDATE on "file" for each ROW execute function "file_preserve_owner_fn"();`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "file_kind_index";`);
    this.addSql(`alter table "file" drop constraint "file_kind_check";`);
    this.addSql(`drop trigger if exists "preserve_owner" on "file";`);
    this.addSql(`drop function if exists "file_preserve_owner_fn"();`);
    this.addSql(`alter table "file" drop column "kind";`);
    this.addSql(
      `create or replace function "file_preserve_owner_fn"() returns trigger as \$\$ begin if (new."workspace_id" is not null and new."workspace_id" is distinct from old."workspace_id") then raise exception 'File owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create trigger "preserve_owner" BEFORE UPDATE on "file" for each ROW execute function "file_preserve_owner_fn"();`,
    );
  }
}
