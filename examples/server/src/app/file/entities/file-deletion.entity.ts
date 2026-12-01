import { t } from '@mikro-orm/core';
import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { BaseEntity } from '@nest-boot/database';

@Entity({
  policies: [
    {
      command: 'select',
      roles: ['authenticated'],
      using: ({ workspaceId }) =>
        `"${workspaceId}" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    },
    {
      command: 'delete',
      roles: ['authenticated'],
      using: ({ workspaceId }) =>
        `"${workspaceId}" = nullif(current_setting('app.auth.workspace.id', true), '')::uuid`,
    },
    {
      command: 'insert',
      roles: ['authenticated'],
      check: 'pg_trigger_depth() > 0',
    },
  ],
})
export class FileDeletion extends BaseEntity {
  @Property({ type: t.text, unique: true })
  storageKey!: string;

  @Property({ type: t.uuid })
  workspaceId!: string;
}
