const memberPermissions = [
  'project-management:read',
  'project-management:write',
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
    defaultPermissions: ['project-management:read'],
  },
} as const;
