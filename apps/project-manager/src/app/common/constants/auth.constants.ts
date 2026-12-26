const memberWritableResources = [
  'issue',
  'issue-label',
  'project',
  'project-label',
  'issue-comment',
  'project-comment',
  'agent-skill',
  'workspace-file',
] as const;

const settingsResources = ['issue-status', 'project-status', 'cycle'] as const;

export const writableResources = [
  ...memberWritableResources,
  ...settingsResources,
] as const;
export const managedResources = [
  'issue',
  'project',
  'issue-comment',
  'project-comment',
  'agent-skill',
] as const;

export const readableResources = [
  ...memberWritableResources,
  'issue-history',
  'issue-status',
  'cycle',
  'project-history',
  'project-status',
] as const;

const memberPermissions = [
  ...readableResources.map((resource) => `${resource}:read` as const),
  ...memberWritableResources.map((resource) => `${resource}:write` as const),
] as const;

export const projectManagementPermissions = [
  ...memberPermissions,
  ...settingsResources.map((resource) => `${resource}:write` as const),
  ...managedResources.map((resource) => `${resource}:manage` as const),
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
