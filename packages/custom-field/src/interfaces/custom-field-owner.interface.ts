import type { Ref } from "@mikro-orm/core";
import type { Workspace } from "@nest-boot/auth";

import type { WithCustomFields } from "./with-custom-fields.interface.js";

export interface CustomFieldOwner extends WithCustomFields {
  id: string;
  workspace: Ref<Workspace>;
}
