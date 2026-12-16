import { defineConfig } from 'i18next-cli';

export default defineConfig({
  locales: ['en', 'zh'],
  extract: {
    input:
      'web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}',
    output: 'web/public/locales/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
  },
});
