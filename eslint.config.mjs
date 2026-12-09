import js from "@eslint/js";
import globals from "globals";
import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";
import importPlugin from "eslint-plugin-import";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import separatedBlockStatements from "./eslint-rules/separated-block-statements.cjs";

export default [
  {
    ignores: [".webpack/**", "out/**", "coverage/**", "node_modules/**", "**/*.js", "**/*.mjs"]
  },
  js.configs.recommended,
  importPlugin.flatConfigs.recommended,
  importPlugin.flatConfigs.electron,
  importPlugin.flatConfigs.typescript,
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: {
      parser: tsParser,
      globals: { ...globals.browser, ...globals.node }
    },
    plugins: {
      "@typescript-eslint": tsPlugin
    },
    rules: {
      ...tsPlugin.configs["eslint-recommended"].overrides[0].rules,
      ...tsPlugin.configs.recommended.rules,
      "@typescript-eslint/no-var-requires": "off",
      "import/default": "off",
      "lines-between-class-members": ["error", "always", { exceptAfterSingleLine: true }],
      "import/no-unresolved": ["error", { ignore: ["^vitest/config$", "^@typescript-eslint/parser$"] }]
    }
  },
  {
    files: ["eslint-rules/**/*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: globals.node
    }
  },
  prettierRecommended,
  {
    name: "tbk/local-rules",
    plugins: {
      local: {
        rules: {
          "separated-block-statements": separatedBlockStatements
        }
      }
    },
    rules: {
      "local/separated-block-statements": "error"
    }
  }
];
