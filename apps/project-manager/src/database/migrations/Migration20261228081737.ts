import { Migration } from '@mikro-orm/migrations';
import { toSearchableText } from '@nest-boot/database';

export class Migration20261228081737 extends Migration {
  override name = 'Migration20261228081737';

  override async up(): Promise<void> {
    // Populating the derived search column must not change workflow timestamps.
    await this.execute(
      'alter table issue_status disable trigger set_updated_at',
    );
    let cursor = '00000000-0000-0000-0000-000000000000';
    for (;;) {
      const rows = await this.getEntityManager().execute<
        Array<{ id: string; name: string }>
      >(
        'select id, name from issue_status where id > ? and searchable_name is null order by id limit 500',
        [cursor],
      );
      if (!rows.length) break;
      const tokens = rows.map(({ id, name }) => ({
        id,
        words: toSearchableText(name),
      }));
      await this.execute(
        `update issue_status as s set searchable_name = to_tsvector('simple', input.words)
         from jsonb_to_recordset(?::jsonb) as input(id uuid, words text)
         where s.id = input.id`,
        [JSON.stringify(tokens)],
      );
      cursor = rows[rows.length - 1].id;
    }
    await this.execute(
      'alter table issue_status enable trigger set_updated_at',
    );
  }

  override down(): void {
    // The preceding migration drops the derived column on rollback.
  }
}
