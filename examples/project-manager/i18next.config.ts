import { defineConfig } from 'i18next-cli';

import { languages } from './i18n.js';
import { WorkspaceInvitationStatus } from './web/gql/graphql.js';
import {
  authPermissionValues,
  getPermissionOption,
} from './web/lib/permissions.js';

export default defineConfig({
  locales: languages,
  extract: {
    input: [
      'src/**/*.ts',
      'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}',
    ],
    output: 'locales/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
    preservePatterns: [
      ...['name', 'email'].flatMap((field) => [
        `workspace-member:details.form.${field}.label`,
        `workspace-member:details.form.${field}.description`,
      ]),
      ...Object.values(WorkspaceInvitationStatus)
        .filter((status) => status !== WorkspaceInvitationStatus.PENDING)
        .map((status) => `workspace:invite.error.status.${status}`),
      ...authPermissionValues.flatMap((permission) => {
        const { name, description } = getPermissionOption(permission);
        return [name, description];
      }),
    ],
  },
});
