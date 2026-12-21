import type { ApiKey } from "../entities/api-key.entity.js";

/** Only these persisted fields may cross the service and request boundaries. */
export const API_KEY_RECORD_FIELDS = Object.freeze([
  "id",
  "kind",
  "name",
  "start",
  "prefix",
  "permissions",
  "createdAt",
  "updatedAt",
  "lastModifiedAt",
  "revokedAt",
  "lastUsedAt",
  "expiresAt",
  "user",
  "member",
  "systemAccount",
  "createdByUser",
  "createdByWorkspaceMember",
  "lastModifiedByUser",
  "lastModifiedByWorkspaceMember",
  "revokedByUser",
  "revokedByWorkspaceMember",
] satisfies (keyof ApiKey)[]);

type RecordField = (typeof API_KEY_RECORD_FIELDS)[number];
type RecordGetter =
  | "createdBy"
  | "lastModifiedBy"
  | "revokedBy"
  | "memberId"
  | "workspaceId"
  | "systemAccountId";

/** Credential metadata with the getters available on its concrete prototype. */
export type ApiKeyRecord<Key extends Pick<ApiKey, RecordField> = ApiKey> = Pick<
  Key,
  RecordField | Extract<keyof Key, RecordGetter>
>;
