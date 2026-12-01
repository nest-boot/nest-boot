import type { Ref } from '@mikro-orm/core';
import type { WorkspaceMember } from '@nest-boot/auth';
import type { WithSoftDelete as BaseWithSoftDelete } from '@nest-boot/database';

export interface WithSoftDelete extends BaseWithSoftDelete {
  deletedBy: Ref<WorkspaceMember> | null;
}
