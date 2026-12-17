import { defineConfig } from 'i18next-cli';

import { i18nOptions } from './i18n.js';

export default defineConfig({
  locales: i18nOptions.supportedLngs,
  extract: {
    input: [
      'src/**/*.ts',
      'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}',
    ],
    output: 'locales/{{language}}/{{namespace}}.json',
    defaultNS: i18nOptions.defaultNS,
  },
});
