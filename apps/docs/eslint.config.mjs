import react from "@eslint-react/eslint-plugin";
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import hooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores([
    ".output/**",
    ".nitro/**",
    ".tanstack/**",
    ".vercel/**",
    "dist/**",
    "src/routeTree.gen.ts",
  ]),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ["**/*.tsx"],
    extends: [
      react.configs["recommended-typescript"],
      hooks.configs.flat.recommended,
    ],
  },
);
