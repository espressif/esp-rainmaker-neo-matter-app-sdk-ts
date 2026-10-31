/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/// <reference types="jest" />

/*
 * Integration test setup for @espressif/rainmaker-neo-matter-sdk.
 * Mirrors the ESPRMNeo base SDK integration setup but scoped to the published
 * @espressif/rainmaker-neo-base-sdk package.
 */

import type { ESPRMNeoBaseConfig } from "@espressif/rainmaker-neo-base-sdk";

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
      )} for RMNeo Matter integration tests.`
    );
  }
  return v;
}

/** Get SDK config from env. Accepts CDK-style (ApiGatewayUrl, StackRegion, ...) or RMNEO_* names. */
export function getIntegrationTestConfig(): ESPRMNeoBaseConfig {
  let baseUrl = envRequired("ApiGatewayUrl", "RMNEO_BASE_URL").replace(
    /\/$/,
    ""
  );
  // Legacy env: stage path was separate; fold into baseUrl when present.
  const apiPath = env("TEST_API_PATH", "RMNEO_API_PATH");
  if (apiPath) {
    baseUrl = `${baseUrl}/${apiPath.replace(/^\//, "").replace(/\/$/, "")}`;
  }

  let userApiBase =
    env("TEST_USER_API_BASE", "RMNEO_USER_API_BASE")?.replace(/\/$/, "") || "";
  if (!userApiBase) {
    // Legacy split User API env vars → single userApiBase.
    const userApiBaseUrl = env(
      "TEST_USER_API_BASE_URL",
      "EspUserApiUrl",
      "RMNEO_USER_API_BASE_URL"
    );
    if (userApiBaseUrl) {
      const userApiPath =
        env("TEST_USER_API_PATH", "RMNEO_USER_API_PATH") || "";
      const host = userApiBaseUrl.replace(/\/$/, "");
      const path = userApiPath.replace(/^\//, "").replace(/\/$/, "");
      userApiBase = path ? `${host}/${path}` : host;
    }
  }
  if (!userApiBase) {
    throw new Error(
      "Missing required env for User API base: one of TEST_USER_API_BASE, RMNEO_USER_API_BASE, TEST_USER_API_BASE_URL, EspUserApiUrl, RMNEO_USER_API_BASE_URL"
    );
  }

  return {
    baseUrl,
    userApiBase,
    awsRegion: envRequired("StackRegion", "RMNEO_AWS_REGION"),
    iotEndpoint: envRequired("IoTEndpointUrl", "RMNEO_IOT_ENDPOINT"),
  };
}

export function getIntegrationTestUser(): {
  username: string;
  password: string;
} | null {
  const username = env("TEST_USERNAME", "RMNEO_TEST_USERNAME");
  const password = env("TEST_PASSWORD", "RMNEO_TEST_PASSWORD");
  if (!username || !password) return null;
  return { username, password };
}
