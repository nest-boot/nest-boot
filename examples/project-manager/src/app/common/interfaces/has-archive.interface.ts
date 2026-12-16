import type { Ref } from '@mikro-orm/core';
import type { WorkspaceMember } from '@nest-boot/auth';

export interface HasArchive {
  archivedAt: Date | null;
  archivedBy: Ref<WorkspaceMember> | null;
}
