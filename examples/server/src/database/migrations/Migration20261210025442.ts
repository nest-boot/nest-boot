import { Migration } from '@mikro-orm/migrations';

export class Migration20261210025442 extends Migration {
  override name = 'Migration20261210025442';

  override up(): void {
    this.addSql(
      `lock table "file", "file_reference" in access exclusive mode;`,
    );
    this.addSql(`do $$
      begin
        if exists (select 1 from "file" where "user_id" is not null)
          or exists (select 1 from "file_reference" where "user_id" is not null or "workspace_id" is null)
        then
          raise exception 'Migrate or export personal files before enabling workspace-only file storage';
        end if;
      end
      $$;`);
    this.addSql(
      `drop policy "file_reference_target_scope" on "file_reference";`,
    );
    this.addSql(`drop policy "file_reference_all_policy" on "file_reference";`);
    this.addSql(`drop policy "file_all_policy" on "file";`);
    this.addSql(`drop index "file_id_index";`);
    this.addSql(
      `alter table "file_reference" drop column "user_id", alter column "workspace_id" set not null;`,
    );
    this.addSql(`alter table "file" drop column "user_id";`);
    this.addSql(
      `create index "file_id_index" on "file" ("id") where ("workspace_id" is null or "status" != 'ready');`,
    );
    this.addSql(
      `create or replace function "file_preserve_owner_fn"() returns trigger as \$\$ begin if (new."workspace_id" is not null and new."workspace_id" is distinct from old."workspace_id") then raise exception 'File owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create or replace function "file_reference_preserve_owner_fn"() returns trigger as \$\$ begin if new."workspace_id" is distinct from old."workspace_id" then raise exception 'File reference owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create policy "file_all_policy" on "file" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this.addSql(
      `create policy "file_reference_all_policy" on "file_reference" to "authenticated" using ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid) with check ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid);`,
    );
    this
      .addSql(`create policy "file_reference_target_scope" on "file_reference" as restrictive to "authenticated" using (true) with check (exists (
      select 1 from "public"."file"
      where "file"."id" = "file_reference"."file_id" and "file"."status" = 'ready'
        and ("file_reference"."workspace_id" is not null and "file"."workspace_id" = "file_reference"."workspace_id")
      for share of "file"
    ) and (("owner_type" = 'comment' and exists (
      select 1 from "public"."comment" as target
      where target."id" = "file_reference"."owner_id"
        and "file_reference"."workspace_id" is not null and target."workspace_id" = "file_reference"."workspace_id"
    )) or ("owner_type" = 'issue' and exists (
      select 1 from "public"."issue" as target
      where target."id" = "file_reference"."owner_id"
        and "file_reference"."workspace_id" is not null and target."workspace_id" = "file_reference"."workspace_id"
    ))));`);
  }

  override down(): void {
    this.addSql(
      `drop policy "file_reference_target_scope" on "file_reference";`,
    );
    this.addSql(`drop policy "file_reference_all_policy" on "file_reference";`);
    this.addSql(`drop policy "file_all_policy" on "file";`);
    this.addSql(`drop index "file_id_index";`);
    this.addSql(`alter table "file" add column "user_id" uuid null;`);
    this.addSql(
      `alter table "file_reference" add column "user_id" uuid null, alter column "workspace_id" drop not null;`,
    );
    this.addSql(
      `create index "file_user_id_created_at_index" on "file" ("user_id", "created_at");`,
    );
    this.addSql(
      `create index "file_reference_user_id_file_id_index" on "file_reference" ("user_id", "file_id");`,
    );
    this.addSql(
      `alter table "file" add constraint "file_user_id_id_unique" unique ("user_id", "id");`,
    );
    this.addSql(
      `alter table "file" add constraint "file_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete set null;`,
    );
    this.addSql(
      `alter table "file" add constraint "file_owner_check" check (num_nonnulls("user_id", "workspace_id") <= 1);`,
    );
    this.addSql(
      `alter table "file" add constraint "file_user_audit_check" check ("user_id" is null or ("created_by_id" is null and "last_modified_by_id" is null));`,
    );
    this.addSql(
      `alter table "file_reference" add constraint "file_reference_user_id_id_unique" unique ("user_id", "id");`,
    );
    this.addSql(
      `alter table "file_reference" add constraint "file_reference_user_id_foreign" foreign key ("user_id") references "user" ("id") on delete cascade;`,
    );
    this.addSql(
      `alter table "file_reference" add constraint "file_reference_owner_scope_check" check (num_nonnulls("user_id", "workspace_id") = 1);`,
    );
    this.addSql(
      `create index "file_id_index" on "file" ("id") where (("user_id" is null and "workspace_id" is null) or "status" != 'ready');`,
    );
    this.addSql(
      `create or replace function "file_preserve_owner_fn"() returns trigger as \$\$ begin if (new."user_id" is not null and new."user_id" is distinct from old."user_id") or (new."workspace_id" is not null and new."workspace_id" is distinct from old."workspace_id") then raise exception 'File owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create or replace function "file_reference_preserve_owner_fn"() returns trigger as \$\$ begin if new."user_id" is distinct from old."user_id" or new."workspace_id" is distinct from old."workspace_id" then raise exception 'File reference owner cannot be changed' using errcode = '42501'; end if; return new; end; \$\$ language plpgsql;`,
    );
    this.addSql(
      `create policy "file_all_policy" on "file" to "authenticated" using ((("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid and "workspace_id" is null) or ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid and "user_id" is null))) with check ((("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid and "workspace_id" is null) or ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid and "user_id" is null)));`,
    );
    this.addSql(
      `create policy "file_reference_all_policy" on "file_reference" to "authenticated" using ((("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid and "workspace_id" is null) or ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid and "user_id" is null))) with check ((("user_id" = nullif(current_setting('app.auth.user.id', true), '')::uuid and "workspace_id" is null) or ("workspace_id" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid and "user_id" is null)));`,
    );
    this
      .addSql(`create policy "file_reference_target_scope" on "file_reference" as restrictive to "authenticated" using (true) with check (exists (
      select 1 from "public"."file"
      where "file"."id" = "file_reference"."file_id" and "file"."status" = 'ready'
        and (("file_reference"."user_id" is not null and "file_reference"."workspace_id" is null and "file"."user_id" = "file_reference"."user_id") or ("file_reference"."workspace_id" is not null and "file_reference"."user_id" is null and "file"."workspace_id" = "file_reference"."workspace_id"))
      for share of "file"
    ) and (("owner_type" = 'comment' and exists (
      select 1 from "public"."comment" as target
      where target."id" = "file_reference"."owner_id"
        and "file_reference"."workspace_id" is not null and "file_reference"."user_id" is null and target."workspace_id" = "file_reference"."workspace_id"
    )) or ("owner_type" = 'issue' and exists (
      select 1 from "public"."issue" as target
      where target."id" = "file_reference"."owner_id"
        and "file_reference"."workspace_id" is not null and "file_reference"."user_id" is null and target."workspace_id" = "file_reference"."workspace_id"
    ))));`);
  }
}
