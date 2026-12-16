import type { Ref } from '@mikro-orm/core';
import type { WorkspaceMember } from '@nest-boot/auth';

export interface HasTrash {
  trashedAt: Date | null;
  trashedBy: Ref<WorkspaceMember> | null;
}
