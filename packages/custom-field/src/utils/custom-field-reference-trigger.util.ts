import type { TriggerDef } from "@mikro-orm/core";
import type { Type } from "@nestjs/common";

import type { CustomFieldOwner } from "../interfaces/custom-field-owner.interface.js";
import { customFieldOwnerNameSchema } from "../schemas/custom-field-owner-name.schema.js";

/**
 * Maintains incoming and outgoing references on hard deletion.
 * @param entity - Lazy reference to the decorated owner class.
 * @returns A PostgreSQL trigger for the owning example entity.
 */
export function customFieldReferenceTrigger(
  entity: () => Type<CustomFieldOwner>,
): TriggerDef {
  return {
    name: "delete_custom_field_references",
    timing: "before",
    events: ["delete"],
    body: () => {
      const ownerType = customFieldOwnerNameSchema.parse(entity().name);
      return `delete from public.custom_field_reference where workspace_id = old.workspace_id and owner_type = '${ownerType}' and owner_id = old.id;
    if exists (select 1 from public.workspace where id = old.workspace_id) and exists (select 1 from public.custom_field_reference where workspace_id = old.workspace_id and target_entity_type = '${ownerType}' and target_entity_id = old.id) then
      raise exception 'Entity is referenced by a custom field' using errcode = '23503';
    end if;
    return old;`;
    },
  };
}
