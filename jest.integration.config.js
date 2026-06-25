/** @type {import('ts-jest').JestConfigWithTsJest} **/

// Real-backend integration tests. Run explicitly via `npm run test:integration`
// with credentials in .env.test; excluded from the default `npm test` lane.
export default {
  preset: "ts-jest",
  testEnvironment: "node",
  displayName: "@espressif/rmng-matter-sdk (integration)",
  testMatch: ["<rootDir>/__tests__/integration/**/*.(spec|test).[jt]s?(x)"],
  setupFiles: ["<rootDir>/jest.setup.ts"],
};
