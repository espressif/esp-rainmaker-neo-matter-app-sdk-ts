/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { ESPRMNeoBase } from "@espressif/rainmaker-neo-base-sdk";
import { config } from "dotenv";
import { resolve } from "path";

import { MATTER_NODE_CONFIG_DATA_MODEL } from "./src/utils/constants";

// Load environment variables for tests from an optional .env.test file.
config({ path: resolve(__dirname, ".env.test") });

// ESPRMNeoMatterBase.configure() declares the Matter data model shadowless so
// the base SDK does not subscribe pure Matter nodes to an AWS IoT shadow they
// do not have. Most suites build ESPRMNeoMatterNode instances without calling
// configure(), so mirror that declaration here; otherwise every construction
// logs a caught "Failed to subscribe to MQTT updates" error.
ESPRMNeoBase.registerShadowlessDataModel(MATTER_NODE_CONFIG_DATA_MODEL);

if (typeof globalThis.TextEncoder === "undefined") {
  const { TextEncoder, TextDecoder } = require("util");
  globalThis.TextEncoder = TextEncoder;
  globalThis.TextDecoder = TextDecoder as any;
}

// Polyfill fetch for jsdom environments (jsdom strips Node globals)
if (typeof globalThis.fetch === "undefined") {
  require("whatwg-fetch");
}

const nodeCrypto = require("crypto");
if (typeof (globalThis.crypto as any)?.createHash !== "function") {
  (globalThis as any).crypto = globalThis.crypto || {};
  (globalThis.crypto as any).createHash =
    nodeCrypto.createHash.bind(nodeCrypto);
  (globalThis.crypto as any).createHmac =
    nodeCrypto.createHmac.bind(nodeCrypto);
  if (!globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues =
      nodeCrypto.webcrypto.getRandomValues.bind(nodeCrypto.webcrypto);
  }
}
