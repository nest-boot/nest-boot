import { defineConfig } from 'i18next-cli';

import { languages } from './i18n.js';

export default defineConfig({
  locales: languages,
  extract: {
    input: [
      'src/**/*.ts',
      'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}',
    ],
    output: 'locales/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
    // Permission labels and other dynamic keys are resolved at runtime.
    removeUnusedKeys: false,
  },
});
