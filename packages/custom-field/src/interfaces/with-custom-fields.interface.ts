import type { Opt } from "@mikro-orm/core";

import type { JsonValue } from "../types/json-value.type.js";

export interface WithCustomFields {
  customFields: Opt<Record<string, JsonValue>>;
}
