import type { Opt } from "@mikro-orm/core";
import { InterfaceType } from "@nest-boot/graphql";

import type { JsonValue } from "../types/json-value.type.js";

@InterfaceType({
  description:
    "Interface implemented by workspace domain resources that support dynamic custom field values.",
})
export abstract class HasCustomFields {
  // The resolver exposes permission-checked values instead of the stored JSON document.
  declare customFields: Opt<Record<string, JsonValue>>;
}
