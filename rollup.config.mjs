import typescript from "@rollup/plugin-typescript";
import resolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import json from "@rollup/plugin-json";
import { defineConfig } from "rollup";

// Do not bundle the base SDK; it is a peer dependency
const external = ["@espressif/rmng-base-sdk"];

const buildPlugins = () => [
  resolve({ preferBuiltins: true, extensions: [".js", ".ts"] }),
  commonjs(),
  json(),
  typescript({
    tsconfig: "tsconfig.json",
    declaration: false,
  }),
];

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
  plugins: buildPlugins(),
});

const cjsConfig = defineConfig({
  input: "src/index.ts",
  output: {
    dir: "dist/cjs",
    format: "cjs",
    sourcemap: true,
    preserveModules: true,
    preserveModulesRoot: "src",
    entryFileNames: "[name].cjs",
    exports: "named",
  },
  external,
  plugins: buildPlugins(),
});

export default [esmConfig, cjsConfig];
