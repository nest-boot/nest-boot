import { raw } from '@mikro-orm/core';
import { Migration } from '@mikro-orm/migrations';
import { tokenizer } from '@nest-boot/database';

export class Migration20261207175132 extends Migration {
  override name = 'Migration20261207175132';

  override async up(): Promise<void> {
    const tokenizeFields = (...values: unknown[]): string | null => {
      const words: string[] = [];
      for (const value of values) {
        if (typeof value === 'string') {
          for (const word of tokenizer(value)) {
            words.push(word);
          }
        }
      }
      return words.join(' ') || null;
    };

    const addTokenizedBackfill = (
      table: 'project' | 'issue' | 'comment',
      column: 'searchable_text' | 'searchable_body',
      rows: Record<string, unknown>[],
      fields: readonly string[],
    ): void => {
      const entries: { id: unknown; tokens: string }[] = [];
      for (const row of rows) {
        const tokens = tokenizeFields(...fields.map((field) => row[field]));
        if (tokens) {
          entries.push({ id: row.id, tokens });
        }
      }
      const batchSize = 500;
      for (let offset = 0; offset < entries.length; offset += batchSize) {
        const batch = entries.slice(offset, offset + batchSize);
        const placeholders = batch.map(() => '(?::uuid, ?)').join(', ');
        const params = batch.flatMap((entry) => [entry.id, entry.tokens]);
        this.addSql(
          raw(
            `update "${table}" as t set "${column}" = nullif(to_tsvector('simple', v.tokens), ''::tsvector) from (values ${placeholders}) as v(id, tokens) where t."id" = v.id;`,
            params,
          ),
        );
      }
    };

    const [existing] = await this.execute(`
      select
        to_regclass('public.project') is not null as project_exists,
        to_regclass('public.issue') is not null as issue_exists,
        to_regclass('public.comment') is not null as comment_exists;
    `);

    const projects = existing?.project_exists
      ? await this.execute(`select "id", "name", "description" from "project";`)
      : [];
    this.addSql(`alter table "project" add "searchable_text" tsvector null;`);
    addTokenizedBackfill('project', 'searchable_text', projects, [
      'name',
      'description',
    ]);
    this.addSql(
      `create index "project_searchable_text_index" on "public"."project" using gin("searchable_text");`,
    );

    const issues = existing?.issue_exists
      ? await this.execute(`select "id", "title", "description" from "issue";`)
      : [];
    this.addSql(`alter table "issue" add "searchable_text" tsvector null;`);
    addTokenizedBackfill('issue', 'searchable_text', issues, [
      'title',
      'description',
    ]);
    this.addSql(
      `create index "issue_searchable_text_index" on "public"."issue" using gin("searchable_text");`,
    );

    const comments = existing?.comment_exists
      ? await this.execute(`select "id", "body" from "comment";`)
      : [];
    this.addSql(`alter table "comment" add "searchable_body" tsvector null;`);
    addTokenizedBackfill('comment', 'searchable_body', comments, ['body']);
    this.addSql(
      `create index "comment_searchable_body_index" on "public"."comment" using gin("searchable_body");`,
    );
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index "comment_searchable_body_index";`);
    this.addSql(`alter table "comment" drop column "searchable_body";`);

    this.addSql(`drop index "issue_searchable_text_index";`);
    this.addSql(`alter table "issue" drop column "searchable_text";`);

    this.addSql(`drop index "project_searchable_text_index";`);
    this.addSql(`alter table "project" drop column "searchable_text";`);
  }
}
