import { defineConfig } from 'i18next-cli';

import { languages } from './i18n.js';
import { Permission, WorkspaceInvitationStatus } from './web/gql/graphql.js';
import { getPermissionOption } from './web/lib/permissions.js';

export default defineConfig({
  locales: languages,
  extract: {
    input: [
      'src/**/*.ts',
      'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}',
    ],
    ignore: ['**/*.spec.{ts,tsx}'],
    output: 'locales/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
    sort: false,
    preservePatterns: [
      ...Object.values(WorkspaceInvitationStatus)
        .filter((status) => status !== WorkspaceInvitationStatus.PENDING)
        .map((status) => `workspace:invite.error.status.${status}`),
      ...Object.values(Permission).flatMap((permission) => {
        const { name, description } = getPermissionOption(permission);
        return [name, description];
      }),
    ],
  },
});
