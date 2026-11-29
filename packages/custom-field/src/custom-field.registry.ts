import type { Ref } from "@mikro-orm/core";
import type { AuthContext, Workspace } from "@nest-boot/auth";
import type { Type } from "@nestjs/common";

import type { WithCustomFields } from "./utils/mixin-custom-fields.util.js";

export interface CustomFieldOwner extends WithCustomFields {
  id: string;
  workspace: Ref<Workspace>;
}
export interface CustomFieldRegistration<
  T extends CustomFieldOwner = CustomFieldOwner,
> {
  entity: Type<T>;
  beforeUpdate?(owner: T, authContext: AuthContext): void;
}
export const CUSTOM_FIELD_ENTITIES = Symbol("CUSTOM_FIELD_ENTITIES");
