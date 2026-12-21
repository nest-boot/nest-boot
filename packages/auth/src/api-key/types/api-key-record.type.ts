import type { ApiKey } from "../entities/api-key.entity.js";
import type { SystemApiKey } from "../entities/system-api-key.entity.js";
import type { UserApiKey } from "../entities/user-api-key.entity.js";
import type { WorkspaceApiKey } from "../entities/workspace-api-key.entity.js";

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

type RecordsByKind = {
  [Key in UserApiKey | WorkspaceApiKey | SystemApiKey as Key["kind"]]: Pick<
    Key,
    RecordField | Extract<keyof Key, RecordGetter>
  >;
};

/** Credential metadata discriminated by kind, including the corresponding relation and getters. */
export type ApiKeyRecord<Key extends Pick<ApiKey, "kind"> = ApiKey> =
  RecordsByKind[Key["kind"]];
