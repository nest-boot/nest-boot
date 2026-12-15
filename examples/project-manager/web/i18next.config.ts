import { defineConfig } from "i18next-cli";

export default defineConfig({
  locales: ["en", "zh"],
  extract: {
    input:
      "{app,components,contexts,graphql,hooks,lib,schemas,utils}/**/*.{js,jsx,ts,tsx}",
    output: "public/locales/{{language}}/{{namespace}}.json",
    defaultNS: "common",
  },
});
