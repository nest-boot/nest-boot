import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import resourcesToBackend from "i18next-resources-to-backend";
import { initReactI18next } from "react-i18next";

import { languages } from "../../i18n.js";

const backend = resourcesToBackend(
  (language: string, namespace: string) =>
    import(`../../locales/${language}/${namespace}.json`, {
      with: { type: "json" },
    }),
);

await i18n
  .use(backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    supportedLngs: languages,
    fallbackLng: languages[0],
    load: "languageOnly",
    interpolation: { escapeValue: false },
    ns: ["common"],
    detection: {
      order: ["localStorage", "navigator", "htmlTag"],
      caches: ["localStorage"],
    },
  });

export default i18n;
