import type { Ref } from '@mikro-orm/core';
import type { Workspace } from '@nest-boot/auth';
import type { HasCustomFields } from '@nest-boot/custom-field';

export interface CustomFieldSnapshot extends HasCustomFields {
  source: Ref<HasCustomFields & { id: string; workspace: Ref<Workspace> }>;
}
