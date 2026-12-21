import type { ApiKey } from "../entities/api-key.entity.js";
import type { API_KEY_RECORD_FIELDS } from "./api-key-record.type.js";

/** Persisted fields available before narrowing the STI root. */
export type ApiKeyMetadata = Pick<
  ApiKey,
  (typeof API_KEY_RECORD_FIELDS)[number]
>;
