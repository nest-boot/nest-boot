import type { Ref } from '@mikro-orm/core';
import type { WorkspaceMember } from '@nest-boot/auth';

export interface WithTrash {
  trashedAt: Date | null;
  trashedBy: Ref<WorkspaceMember> | null;
}
