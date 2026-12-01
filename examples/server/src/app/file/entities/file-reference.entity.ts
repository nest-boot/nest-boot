import { DeferMode, type Ref } from '@mikro-orm/core';
import {
  Check,
  Entity,
  Index,
  ManyToOne,
  Unique,
} from '@mikro-orm/decorators/legacy';
import { Workspace, workspaceScopePolicy } from '@nest-boot/auth';
import { BaseEntity } from '@nest-boot/database';

import { Comment } from '@/app/comment/entities/comment.entity.js';
import { Issue } from '@/app/issue/entities/issue.entity.js';

import { File } from './file.entity.js';

// Hold the file row until the referencing transaction commits so deletion sees the reference.
const fileMatchesWorkspace = `exists (
  select 1 from public.file
  where file.id = file_reference.file_id
    and file.deleted_at is null
    and file.workspace_id = file_reference.workspace_id
  for share of file
)`;
const ownerMatchesWorkspace = `(
  (owner_type = 'issue' and exists (
    select 1 from public.issue
    where issue.id = file_reference.owner_id and issue.workspace_id = file_reference.workspace_id
  )) or
  (owner_type = 'comment' and exists (
    select 1 from public.comment
    where comment.id = file_reference.owner_id and comment.workspace_id = file_reference.workspace_id
  ))
)`;

@Entity({
  policies: [
    workspaceScopePolicy(),
    {
      name: 'file_reference_target_scope',
      type: 'restrictive',
      roles: ['authenticated'],
      using: 'true',
      check: `${fileMatchesWorkspace} and ${ownerMatchesWorkspace}`,
    },
  ],
})
@Check({ property: 'owner', expression: "owner_type in ('issue', 'comment')" })
@Unique({ properties: ['owner', 'file'] })
@Index({ properties: ['workspace', 'file'] })
export class FileReference extends BaseEntity {
  @ManyToOne(() => [Issue, Comment], { ref: true, discriminator: 'owner' })
  owner!: Ref<Issue | Comment>;

  @ManyToOne(() => File, {
    ref: true,
    deleteRule: 'no action',
    deferMode: DeferMode.INITIALLY_DEFERRED,
  })
  file!: Ref<File>;

  @ManyToOne(() => Workspace, { ref: true, deleteRule: 'cascade' })
  workspace!: Ref<Workspace>;
}
