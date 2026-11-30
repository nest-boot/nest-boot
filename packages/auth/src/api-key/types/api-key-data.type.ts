import type { ApiKey } from "../entities/api-key.entity.js";

export type ApiKeyData = Pick<
  ApiKey,
  | "id"
  | "name"
  | "start"
  | "prefix"
  | "revokedAt"
  | "permissions"
  | "createdAt"
  | "updatedAt"
  | "lastUsedAt"
  | "expiresAt"
  | "createdById"
  | "owner"
>;
