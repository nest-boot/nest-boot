import type { TriggerDef } from '@mikro-orm/core';

/**
 * Creates a `BEFORE INSERT` trigger that fills `workspace_id` from
 * `app.auth.workspace.id` when omitted, compensating for shared composite FK
 * join columns where MikroORM omits the column `DEFAULT`.
 * @returns A MikroORM trigger definition for entities with a `workspace` relation.
 */
export function createWorkspaceDefaultTrigger(): TriggerDef<{
  workspace: unknown;
}> {
  return {
    name: 'set_workspace_id',
    timing: 'before',
    events: ['insert'],
    body: (columns) => {
      const workspace = columns.workspace.replaceAll('"', '""');
      return `if new."${workspace}" is null then new."${workspace}" := nullif(current_setting('app.auth.workspace.id', true), '')::uuid; end if; return new;`;
    },
  };
}
