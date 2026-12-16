import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: './schema.gql',
  documents: [
    './web/{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{ts,tsx,gql,graphql}',
  ],
  generates: {
    './web/gql/': {
      preset: 'client',
      presetConfig: {
        /**
         * https://www.apollographql.com/docs/react/data/fragments#with-the-client-preset
         * https://the-guild.dev/graphql/codegen/plugins/typescript/typescript-operations
         */
        fragmentMasking: false,
      },
      config: {
        enumsAsConst: true,
        customDirectives: {
          apolloUnmask: true,
        },
        namingConvention: {
          enumValues: 'keep',
        },
        inlineFragmentTypes: 'mask',
        scalars: {
          Date: { input: 'string', output: 'string' },
          JSON: { input: 'unknown', output: 'unknown' },
          JSONObject: {
            input: 'Record<string, unknown>',
            output: 'Record<string, unknown>',
          },
        },
      },
    },
  },
  hooks: { afterAllFileWrite: ['prettier --write'] },
};

export default config;
