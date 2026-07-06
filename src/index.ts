/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 *
 * ESP Rainmaker NG Matter SDK:
 * base re-exports, types (input/output/matter), Matter base, Fabric, transport (adapters), utils.
 */

export * from "@espressif/rmng-base-sdk";

export * from "./types";
export { ESPRMNGMatterBase } from "./ESPRMNGMatterBase";
export { ESPRMNGFabric } from "./ESPRMNGFabric";
export { ESPRMNGMatterCommissioningRequest } from "./ESPRMNGMatterCommissioningRequest";
export { ESPRMNGMatterDevice } from "./ESPRMNGMatterDevice";
export { ESPRMNGMatterDeviceParam } from "./ESPRMNGMatterDeviceParam";
export {
  ESPRMNGMatterNodeStorage,
  MATTER_NODES_STORAGE_KEY,
} from "./storage/ESPRMNGMatterNodeStorage";
export { ESPRMNGMatterNode } from "./ESPRMNGMatterNode";
export {
  resolveRmngNodeCapabilityContext,
  isRmngPureMatterCapability,
  isRmngHybridMatterCapability,
  buildSyntheticPureMatterCapability,
  isRainmakerThingNodeId,
  isMatterOperationalHexNodeId,
  collectMatterHexOwners,
  isMatterHexAliasOfRainmakerThing,
  isNodeConfigUnavailableError,
  mergeCapabilityForConfigMissingRecovery,
  type RmngNodeCapabilityContext,
} from "./services/ESPRMNGMatterHelpers/TransformMatterNodeDetails/nodeCapabilities";
export * from "./services/ESPRMNGMatterTransport";
export * from "./services/ESPRMNGMatterSubscriptionChannel";
export * from "./utils/export";
export {
  registerClusterConfig,
  setClusterConfig,
  getClusterConfig,
  clearClusterConfig,
  getClusterRegistryEntry,
  encodeClusterParamValue,
} from "./config/clusterRegistry";
export type {
  ClusterParamOption,
  ClusterParamResolver,
  ClusterParamDefinition,
  ClusterRegistryEntry,
  ClusterConfigMap,
} from "./config/cluster.types";
export { MATTER_PARAM_VALUE_UNKNOWN } from "./config/cluster.types";

import "./methods/export";
