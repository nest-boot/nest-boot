import { defineConfig } from "eslint/config";

import base from "../eslint/dist/base.js";
import nestBoot from "../eslint/dist/index.js";

export default defineConfig([...base, ...nestBoot.configs.recommended]);
