/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import typescript from "@rollup/plugin-typescript";
import resolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import json from "@rollup/plugin-json";
import { defineConfig } from "rollup";

// Do not bundle the base SDK; it is a peer dependency
const external = ["@espressif/rainmaker-neo-base-sdk"];

const buildPlugins = (typescriptOptions) => [
  resolve({ preferBuiltins: true, extensions: [".js", ".ts"] }),
  commonjs(),
  json(),
  typescript({ tsconfig: "tsconfig.json", ...typescriptOptions }),
];

// ESM Configuration
const esmConfig = defineConfig({
  input: "src/index.ts",
  output: {
    dir: "dist/esm",
    format: "es",
    sourcemap: true,
    preserveModules: true,
    preserveModulesRoot: "src",
    entryFileNames: "[name].js",
  },
  external,
  plugins: buildPlugins({ declaration: false }),
});

// CommonJS Configuration — also emits the type declarations (dist/types) from
// the same compile, so the .d.ts files are always produced by the exact
// program that built the CJS output. @rollup/plugin-typescript requires
// declarationDir to sit inside output.dir, hence `dir: "dist"` with the
// `cjs/` prefix in entryFileNames; the files still land in dist/cjs.
const cjsConfig = defineConfig({
  input: "src/index.ts",
  output: {
    dir: "dist",
    format: "cjs",
    sourcemap: true,
    preserveModules: true,
    preserveModulesRoot: "src",
    entryFileNames: "cjs/[name].cjs",
    exports: "named",
  },
  external,
  plugins: buildPlugins({
    declaration: true,
    declarationDir: "dist/types",
  }),
});

export default [esmConfig, cjsConfig];
