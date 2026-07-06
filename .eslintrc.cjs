/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  env: { node: true, es2022: true },
  parser: "@typescript-eslint/parser",
  parserOptions: { ecmaVersion: 2022, sourceType: "module" },
  plugins: ["@typescript-eslint"],
  extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
  ignorePatterns: ["dist/", "node_modules/", "docs/", "coverage/", "*.cjs", "*.mjs"],
  rules: {
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": [
      "warn",
      { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
    ],
    "@typescript-eslint/no-var-requires": "off",
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: ["@espressif/rainmaker-*"],
            message:
              "RMNG Matter SDK must not import RainMaker packages. Use @espressif/rmng-base-sdk and RMNG-local types.",
          },
          {
            group: ["**/esp-rainmaker-matter-app-sdk-ts/**"],
            message:
              "Do not import RainMaker Matter SDK sources. Implement RMNG-native helpers under ESPRMNGMatterHelpers.",
          },
          {
            group: ["**/esp-rainmaker-app-sdk-ts/**"],
            message:
              "Do not import legacy RainMaker app SDK sources into RMNG Matter SDK.",
          },
        ],
      },
    ],
  },
};
