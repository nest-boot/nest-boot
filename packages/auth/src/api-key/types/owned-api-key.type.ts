import type { Ref } from "@mikro-orm/core";

import type { ApiKeyOwnerMap } from "../interfaces/api-key-owner-map.interface.js";
import type { ApiKeyRecord } from "./api-key-record.type.js";

/** Persisted credential narrowed to one validated owner kind. */
export type OwnedApiKey<Kind extends keyof ApiKeyOwnerMap> = ApiKeyRecord & {
  readonly ownerType: Kind;
  owner: Ref<ApiKeyOwnerMap[Kind]>;
};
