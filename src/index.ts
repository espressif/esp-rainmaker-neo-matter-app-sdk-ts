/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * ESP Rainmaker NG Matter SDK – same file structure as Rainmaker Matter SDK:
 * base re-exports, types (input/output/matter), Matter base, Fabric, transport (adapters), utils.
 */

export * from "@espressif/rmng-base-sdk";

export * from "./types";
export { ESPRMNGMatterBase } from "./ESPRMNGMatterBase";
export { ESPRMNGFabric } from "./ESPRMNGFabric";
export {
  buildESPRMNGMatterNode,
  getConnectivityFromShadow,
  buildDevicesFromEndpoints,
  buildDevicesFromMatterMetadata,
  ESPRMNGMatterNode,
  MATTER_LOCAL_TRANSPORT_KEY,
} from "./ESPRMNGMatterNode";
export * from "./services/ESPRMNGMatterTransport";
export * from "./services/ESPRMNGMatterSubscriptionChannel";
export * from "./utils/export";

import "./methods/ESPRMNGUser";
import "./methods/ESPRMNGFabric";
import "./methods/ESPRMNGMatterNode";
