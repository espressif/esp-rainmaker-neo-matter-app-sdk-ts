/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/** @type {import('jest').Config} */
export default {
  // Limit workers to avoid OOM on the CI runner
  maxWorkers: 2,
  // Restart workers that exceed this memory
  workerIdleMemoryLimit: "512MB",
  coverageReporters: [
    "text",
    "lcov",
    "json-summary",
    ["cobertura", { file: "cobertura-coverage.xml" }],
  ],
  reporters: [
    "default",
    [
      "jest-junit",
      {
        outputDirectory: "./",
        outputName: "junit.xml",
        suiteName: "jest tests",
        classNameTemplate: "{classname}",
        titleTemplate: "{title}",
        ancestorSeparator: " > ",
        usePathForSuiteName: true,
      },
    ],
  ],
  coverageDirectory: "coverage",
  projects: [
    {
      // Unit lane: hermetic, offline. This is what `npm test` and CI run.
      displayName: "unit",
      preset: "ts-jest",
      testEnvironment: "node",
      testMatch: ["<rootDir>/__tests__/**/*.(spec|test).[jt]s?(x)"],
      testPathIgnorePatterns: [
        "/node_modules/",
        "/dist/",
        "/coverage/",
        "<rootDir>/__tests__/integration/",
      ],
      setupFiles: ["<rootDir>/jest.setup.ts"],
      collectCoverageFrom: [
        "src/**/*.{js,jsx,ts,tsx}",
        "!src/**/*.d.ts",
        "!src/**/*.test.{js,jsx,ts,tsx}",
        "!src/**/index.{js,jsx,ts,tsx}",
      ],
      coverageThreshold: {
        global: {
          branches: 70,
          functions: 75,
          lines: 70,
          statements: 70,
        },
      },
    },
    {
      // Integration lane: real backend, credentials from .env.test. Run
      // explicitly via `npm run test:integration`; never part of `npm test`.
      displayName: "integration",
      preset: "ts-jest",
      testEnvironment: "node",
      testMatch: ["<rootDir>/__tests__/integration/**/*.(spec|test).[jt]s?(x)"],
      testPathIgnorePatterns: ["/node_modules/", "/dist/", "/coverage/"],
      setupFiles: ["<rootDir>/jest.setup.ts"],
    },
  ],
};
