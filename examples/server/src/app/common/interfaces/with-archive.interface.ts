import type { Ref } from '@mikro-orm/core';
import type { WorkspaceMember } from '@nest-boot/auth';

export interface WithArchive {
  archivedAt: Date | null;
  archivedBy: Ref<WorkspaceMember> | null;
}
