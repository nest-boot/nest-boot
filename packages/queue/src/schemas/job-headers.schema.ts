import { z } from "zod";

export const jobHeadersSchema = z.strictObject({
  timezone: z.string(),
  language: z.string(),
  auth: z
    .strictObject({
      userId: z.string().min(1).optional(),
      workspaceId: z.string().min(1).optional(),
      workspaceMemberId: z.string().min(1).optional(),
      apiKeyId: z.string().min(1).optional(),
      oauthAccessTokenId: z.string().min(1).optional(),
    })
    .refine(({ userId, workspaceId }) => !!(userId ?? workspaceId))
    .refine(
      ({ apiKeyId, oauthAccessTokenId }) => !(apiKeyId && oauthAccessTokenId),
    )
    .optional(),
});
