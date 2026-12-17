import { defineConfig } from 'i18next-cli';

import { supportedLngs } from './i18n.js';

export default defineConfig({
  locales: supportedLngs,
  extract: {
    input: [
      'src/**/*.ts',
      'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}',
    ],
    output: 'locales/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
  },
});
