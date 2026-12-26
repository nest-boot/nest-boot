import * as tailwindcss from 'prettier-plugin-tailwindcss';

/** @type {import('prettier').Config} */
export default {
  singleQuote: true,
  trailingComma: 'all',
  overrides: [
    {
      files: ['web/**', 'e2e/**', 'eslint/**'],
      options: { singleQuote: false, plugins: [tailwindcss] },
    },
  ],
};
