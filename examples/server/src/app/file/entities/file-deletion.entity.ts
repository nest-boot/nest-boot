import { t } from '@mikro-orm/core';
import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';
import { workspaceScopePolicy } from '@nest-boot/auth';

@Entity({
  policies: [
    workspaceScopePolicy({ property: 'workspaceId', command: 'select' }),
    workspaceScopePolicy({ property: 'workspaceId', command: 'delete' }),
    {
      command: 'insert',
      roles: ['authenticated'],
      check: 'pg_trigger_depth() > 0',
    },
  ],
})
export class FileDeletion {
  @PrimaryKey({ type: t.text })
  storageKey!: string;

  @Property({ type: t.bigint })
  workspaceId!: string;
}
