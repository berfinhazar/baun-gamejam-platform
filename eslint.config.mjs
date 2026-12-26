import next from "@next/eslint-plugin-next";
import parser from "@typescript-eslint/parser";

export default [{
  files: ["src/**/*.{ts,tsx}", "scripts/**/*.{ts,mjs}", "tests/**/*.ts"],
  languageOptions: { parser, parserOptions: { ecmaFeatures: { jsx: true } } },
  plugins: { "@next/next": next },
  rules: {
    ...next.configs.recommended.rules,
    "no-unreachable": "error", "no-dupe-keys": "error", "no-duplicate-case": "error",
    "no-constant-binary-expression": "error", "no-async-promise-executor": "error",
    "no-fallthrough": "error", "no-self-assign": "error", "no-unsafe-finally": "error",
    "no-unsafe-optional-chaining": "error", "no-debugger": "error", "no-eval": "error",
    "no-cond-assign": "error", "no-sparse-arrays": "error", "no-var": "error",
  },
}];
