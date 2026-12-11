import type { Ref } from "@mikro-orm/core";
import type { Workspace } from "@nest-boot/auth";

import type { HasCustomFields } from "./has-custom-fields.interface.js";

export interface CustomFieldOwner extends HasCustomFields {
  id: string;
  workspace: Ref<Workspace>;
}
