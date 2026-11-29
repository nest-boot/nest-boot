import { t } from '@mikro-orm/core';
import { Entity, Property } from '@mikro-orm/decorators/legacy';
import { workspaceScopePolicy } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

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
export class FileDeletion extends BaseEntity {
  @Property({ type: t.text, unique: true })
  storageKey!: string;

  @Property({ type: t.uuid })
  workspaceId!: string;
}
