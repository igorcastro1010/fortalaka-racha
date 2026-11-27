import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";
import defaultConfig from "./eslint.config.mjs";

// Keep type-aware checks separate from the fast lint used by CI.
export default defineConfig([
  ...defaultConfig,
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "@typescript-eslint": tseslint.plugin },
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: { "@typescript-eslint/await-thenable": "error" },
  },
]);
