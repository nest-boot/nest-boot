import library from "@nest-boot/eslint/library";
import { defineConfig, globalIgnores } from "eslint/config";

export default defineConfig([...library, globalIgnores(["vendor/**"])]);
