export const writableResources = [
  'issue',
  'issue-label',
  'project',
  'project-label',
  'comment',
  'agent-skill',
  'workspace-file',
] as const;

export const readableResources = [
  ...writableResources,
  'issue-history',
  'issue-status',
  'cycle',
  'project-history',
  'project-status',
] as const;

const memberPermissions = [
  ...readableResources.map((resource) => `${resource}:read` as const),
  ...writableResources.map((resource) => `${resource}:write` as const),
] as const;

export const projectManagementPermissions = [
  ...memberPermissions,
  'issue:manage',
  'project:manage',
] as const;

/** Static authorization catalog shared by the schema and Auth services. */
export const authFeatures = {
  user: {
    roles: { user: ['user-api-key:read', 'user-api-key:write'] },
  },
  workspace: {
    enabled: true,
    permissions: projectManagementPermissions,
    roles: {
      owner: projectManagementPermissions,
      admin: projectManagementPermissions,
      member: memberPermissions,
    },
  },
  admin: { enabled: true },
  apiKey: {
    user: { enabled: true },
    workspace: { enabled: true },
    system: { enabled: true },
  },
  oauthProvider: {
    enabled: true,
    allowedPermissions: memberPermissions,
    defaultPermissions: ['issue:read'],
  },
} as const;
