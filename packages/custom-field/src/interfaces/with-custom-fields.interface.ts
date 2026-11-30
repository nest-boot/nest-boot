import type { Opt } from "@mikro-orm/core";
import type { JSONType } from "zod";

export interface WithCustomFields {
  customFields: Opt<Record<string, JSONType>>;
}
