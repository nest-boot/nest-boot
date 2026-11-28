import type { TriggerDef } from '@mikro-orm/core';

/** @returns A trigger that removes references when their owner is hard deleted. */
export function createDeleteFileReferencesTrigger(): TriggerDef {
  return {
    name: 'delete_file_references',
    timing: 'after',
    events: ['delete'],
    body: `delete from public.file_reference
    where owner_type = tg_table_name
      and owner_id = old.id
      and workspace_id = old.workspace_id;
    return old;`,
  };
}
