import type { ApiKey } from "../entities/api-key.entity.js";

export type ApiKeyData = Pick<
  ApiKey,
  | "id"
  | "name"
  | "start"
  | "prefix"
  | "lastModifiedAt"
  | "revokedAt"
  | "permissions"
  | "createdAt"
  | "updatedAt"
  | "lastUsedAt"
  | "expiresAt"
  | "createdByUser"
  | "createdByWorkspaceMember"
  | "lastModifiedByUser"
  | "lastModifiedByWorkspaceMember"
  | "revokedByUser"
  | "revokedByWorkspaceMember"
  | "owner"
>;
