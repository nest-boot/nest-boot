import type { Opt, Ref } from '@mikro-orm/core';
import type { HasWorkspace, WorkspaceMember } from '@nest-boot/auth';
import type { BaseEntity } from '@nest-boot/database';

import type { LabelGroupType } from '../enums/label-group-type.enum.js';
import type { HasAudit } from './has-audit.interface.js';

export interface WorkspaceLabel extends BaseEntity, HasWorkspace, HasAudit {
  name: string;
  color: string;
  description: string | null;
  isGroup: Opt<boolean>;
  groupType: LabelGroupType | null;
  parent: Ref<WorkspaceLabel> | null;
  retiredAt: Date | null;
  retiredBy: Ref<WorkspaceMember> | null;
}
