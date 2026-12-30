import { z } from "zod";

export const jobContextSchema = z.strictObject({
  timezone: z.string(),
  language: z.string(),
  auth: z
    .strictObject({
      userId: z.string().min(1).optional(),
      workspaceId: z.string().min(1).optional(),
      workspaceMemberId: z.string().min(1).optional(),
      permissions: z.array(z.tuple([z.string().min(1), z.string().min(1)])),
    })
    .refine(({ userId, workspaceId }) => !!(userId ?? workspaceId))
    .optional(),
});
