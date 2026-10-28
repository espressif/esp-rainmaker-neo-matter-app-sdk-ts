/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig(
  { ignores: ["dist/", "docs/", "coverage/", "node_modules/"] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: { ...globals.node },
    },
  },
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      // Tests and jest.setup.ts load polyfills and mocks lazily via require().
      "@typescript-eslint/no-require-imports": "off",
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@espressif/rainmaker-*",
                "!@espressif/rainmaker-neo-base-sdk",
              ],
              message:
                "RMNeo Matter SDK must not import RainMaker packages. Use @espressif/rainmaker-neo-base-sdk and RMNeo-local types.",
            },
            {
              group: ["**/esp-rainmaker-matter-app-sdk-ts/**"],
              message:
                "Do not import RainMaker Matter SDK sources. Implement RMNeo-native helpers under ESPRMNeoMatterHelpers.",
            },
            {
              group: ["**/esp-rainmaker-app-sdk-ts/**"],
              message:
                "Do not import legacy RainMaker app SDK sources into RMNeo Matter SDK.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["__tests__/**/*.ts", "jest.setup.ts"],
    languageOptions: { globals: { ...globals.jest } },
  }
);
