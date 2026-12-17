import type { InitOptions } from 'i18next';
import resourcesToBackend from 'i18next-resources-to-backend';

export const backend = resourcesToBackend(
  (language: string, namespace: string) =>
    import(`./locales/${language}/${namespace}.json`, {
      with: { type: 'json' },
    }),
);

export const i18nOptions = {
  supportedLngs: ['en', 'zh'],
  fallbackLng: 'en',
  load: 'languageOnly',
  defaultNS: 'common',
  keySeparator: '.',
  interpolation: { escapeValue: false },
} satisfies InitOptions;
