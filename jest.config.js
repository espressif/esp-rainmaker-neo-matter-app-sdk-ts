/** @type {import('ts-jest').JestConfigWithTsJest} **/

export default {
  preset: "ts-jest",
  testEnvironment: "node",
  displayName: "@espressif/rmng-matter-sdk",
  testMatch: ["<rootDir>/__tests__/**/*.(spec|test).[jt]s?(x)"],
  // Real-backend integration tests run only via `npm run test:integration`
  // (jest.integration.config.js) so the default suite stays hermetic.
  testPathIgnorePatterns: ["<rootDir>/__tests__/integration/"],
  setupFiles: ["<rootDir>/jest.setup.ts"],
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
  collectCoverage: true,
  coverageDirectory: "coverage",
  coverageReporters: [
    "text",
    "lcov",
    "json-summary",
    ["cobertura", { file: "cobertura-coverage.xml" }],
  ],
  collectCoverageFrom: [
    "src/**/*.{js,jsx,ts,tsx}",
    "!src/**/*.d.ts",
    "!src/**/*.test.{js,jsx,ts,tsx}",
    "!src/**/index.{js,jsx,ts,tsx}",
    "!src/proto/**/*",
  ],
};

