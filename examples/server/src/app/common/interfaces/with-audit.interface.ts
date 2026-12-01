import type { Ref } from '@mikro-orm/core';
import type { WorkspaceMember } from '@nest-boot/auth';

export interface WithAudit {
  createdBy: Ref<WorkspaceMember> | null;
  lastModifiedAt: Date | null;
  lastModifiedBy: Ref<WorkspaceMember> | null;
}
