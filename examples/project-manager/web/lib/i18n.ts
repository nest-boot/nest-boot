import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";

import { backend, i18nOptions } from "../../i18n.js";

await i18n
  .use(backend)
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    ...i18nOptions,
    ns: ["common"],
    detection: {
      order: ["localStorage", "navigator", "htmlTag"],
      caches: ["localStorage"],
    },
  });

export default i18n;
