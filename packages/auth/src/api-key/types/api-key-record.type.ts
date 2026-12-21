import { ApiKey } from "../entities/api-key.entity.js";

/** Native ORM record whose credential hash may be omitted from a query. */
export type ApiKeyRecord<Key extends ApiKey = ApiKey> = Omit<Key, "key">;
