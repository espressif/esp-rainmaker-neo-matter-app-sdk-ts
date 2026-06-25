/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/// <reference types="jest" />

/*
 * Integration test setup for @espressif/rmng-matter-sdk.
 * Mirrors the ESPRMNG base SDK integration setup but scoped to the published
 * @espressif/rmng-base-sdk package.
 */

import type { ESPRMNGBaseConfig } from "@espressif/rmng-base-sdk";

// Load environment variables from .env.test if it exists
try {
  const { config } = require("dotenv");
  const { resolve } = require("path");
  config({ path: resolve(__dirname, "../../.env.test") });
} catch {
  // Optional; tests will log and skip gracefully if config is missing
}

// Jest-wide settings for integration tests
jest.setTimeout(45000);

function env(...keys: string[]): string | undefined {
  for (const k of keys) {
    const v = process.env[k];
    if (v !== undefined && v !== "") return v;
  }
  return undefined;
}

function envRequired(...keys: string[]): string {
  const v = env(...keys);
  if (!v) {
    throw new Error(
      `Missing required env: one of ${keys.join(
        ", "
      )} for RMNG Matter integration tests.`
    );
  }
  return v;
}

export function getIntegrationTestConfig(): ESPRMNGBaseConfig {
  const config: ESPRMNGBaseConfig = {
    baseUrl: envRequired("ApiGatewayUrl", "RMNG_BASE_URL"),
    identityId: envRequired("IdentityPoolId", "RMNG_IDENTITY_ID"),
    awsRegion: envRequired("StackRegion", "RMNG_AWS_REGION"),
    userPoolId: envRequired("UserPoolId", "EspUserPoolId", "RMNG_USER_POOL_ID"),
    clientId: envRequired(
      "UserPoolClientId",
      "EspUserPoolClientId",
      "RMNG_CLIENT_ID"
    ),
    iotEndpoint: envRequired("IoTEndpointUrl", "RMNG_IOT_ENDPOINT"),
  };

  const apiPath = env("TEST_API_PATH", "RMNG_API_PATH");
  if (apiPath) (config as any).apiPath = apiPath;

  const userApiBaseUrl = env(
    "TEST_USER_API_BASE_URL",
    "EspUserApiUrl",
    "RMNG_USER_API_BASE_URL"
  );
  if (userApiBaseUrl) (config as any).userApiBaseUrl = userApiBaseUrl;

  const userApiPath = env("TEST_USER_API_PATH", "RMNG_USER_API_PATH");
  if (userApiPath) (config as any).userApiPath = userApiPath;

  return config;
}

export function getIntegrationTestUser():
  | { username: string; password: string }
  | null {
  const username = env("TEST_USERNAME", "RMNG_TEST_USERNAME");
  const password = env("TEST_PASSWORD", "RMNG_TEST_PASSWORD");
  if (!username || !password) return null;
  return { username, password };
}

