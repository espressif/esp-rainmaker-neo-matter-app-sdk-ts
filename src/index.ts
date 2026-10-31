/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * ESP RainMaker Neo Matter SDK.
 *
 * Commissioning: promoting a group to a Matter fabric, the node association
 * and attestation exchange, certificate issuance, and confirming the
 * commissioned node (pure Matter and hybrid).
 *
 * Pure Matter nodes: the node-config metadata channel
 * (`fabric.setNodeConfig`/`getNodeConfig`), an {@link ESPRMNeoMatterNode}
 * model compiled from cluster topology through the app-supplied cluster
 * registry or read back from a derived RainMaker Neo config through the
 * mapping runtime (`src/mapping`), local control over the Matter fabric
 * (`matter_local` transport), the `"matter"` subscription channel, and the
 * discovery-driven node registry.
 * Hybrid (RMNeo + Matter) nodes keep flowing through the base SDK's ordinary
 * config/shadow path.
 */

export * from "@espressif/rainmaker-neo-base-sdk";

// ─── Core classes ────────────────────────────────────────────────────────────

export { ESPRMNeoMatterBase } from "./ESPRMNeoMatterBase";
export { ESPRMNeoFabric } from "./ESPRMNeoFabric";
export { ESPRMNeoMatterCommissioningRequest } from "./ESPRMNeoMatterCommissioningRequest";
export { ESPRMNeoMatterNode } from "./ESPRMNeoMatterNode";

// ─── Contracts ───────────────────────────────────────────────────────────────

export type * from "./types/fabric";
export * from "./types/io/input";
export * from "./types/io/output";
export type * from "./types/node";
export * from "./types/subscription";

// ─── Cluster registry (app-supplied cluster → UI param compilers) ───────────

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
  XyColorComponent,
} from "./config/cluster.types";
export { MATTER_PARAM_VALUE_UNKNOWN } from "./config/cluster.types";

// ─── XY-compound color backing ───────────────────────────────────────────────

export {
  hueSaturationToMatterXy,
  matterXyToHueSaturation,
  MATTER_XY_SCALE,
  MATTER_XY_MAX,
} from "./utils/colorXy";
export { MatterXyColorControl } from "./utils/constants";

// ─── Control transport ───────────────────────────────────────────────────────

export type {
  ESPRMNeoMatterControlAdapterInterface,
  ESPMatterInitConfig,
  ESPMatterControlResult,
  ESPMatterAttributeReadResult,
  ESPMatterSubscribeAttribute,
  ESPMatterAttributeReport,
  ESPMatterSubscribeResult,
} from "./services/ESPRMNeoMatterTransport/ESPRMNeoMatterControlAdapterInterface";
export {
  MatterLocalTransport,
  MATTER_CROSS_CLUSTER_INVOKE_MARKER,
} from "./services/ESPRMNeoMatterTransport/MatterLocalTransport";

// ─── Subscription channel ────────────────────────────────────────────────────

export {
  MatterSubscriptionChannel,
  isMatterLocalControlOnlyNode,
  isMatterSubscribableNode,
} from "./services/ESPRMNeoMatterSubscriptionChannel/MatterSubscriptionChannel";

// ─── Node capability detection + registry ───────────────────────────────────

export {
  resolveRmneoNodeCapabilityContext,
  isRmneoPureMatterCapability,
  isRmneoHybridMatterCapability,
  isMatterOperationalHexNodeId,
  isRainmakerThingNodeId,
  isNodeConfigForbiddenError,
  isNodeConfigUnavailableError,
} from "./services/ESPRMNeoMatterHelpers/nodeCapabilities";
export type { RmneoNodeCapabilityContext } from "./services/ESPRMNeoMatterHelpers/nodeCapabilities";
export {
  registerMatterNodes,
  getMatterNodeByNodeId,
  getMatterNodeByMatterNodeId,
  setMatterNodeLocalTransport,
  clearMatterNodeLocalTransport,
  hydrateHybridLocalControlFromDevice,
} from "./services/ESPRMNeoMatterHelpers/MatterNodeRegistry";
export type { MatterLinkedNode } from "./services/ESPRMNeoMatterHelpers/MatterNodeRegistry";
export {
  attachHybridMatterLocalControl,
  attachHybridMatterLocalControlFromDevice,
  buildHybridMatterParamIndex,
} from "./services/ESPRMNeoMatterHelpers/HybridMatterLocalControl";
export type { HybridControllableNode } from "./services/ESPRMNeoMatterHelpers/HybridMatterLocalControl";
export { readMatterEndpointTopology } from "./services/ESPRMNeoMatterHelpers/ReadMatterEndpointTopology";
export {
  buildMatterNodeConfigPayload,
  buildDerivedNodeConfigPayload,
  buildNodeConfigPayload,
} from "./services/ESPRMNeoMatterHelpers/BuildNodeConfigPayload";
export {
  reconcileNodeTypeWithCloud,
  resolveCloudNodeType,
  resolveConfirmNodeType,
} from "./utils/helpers/commissioning";
export {
  ESPRMNeoMatterNodeType,
  MatterNodeTypes,
  MATTER_LOCAL_TRANSPORT_KEY,
  MatterSubscriptionChannelIds,
  MATTER_DEVICE_TYPE_TO_RAINMAKER,
} from "./utils/constants";

// ─── Errors ──────────────────────────────────────────────────────────────────

export {
  MatterValidationErrorCodes,
  MatterCommissioningErrorCodes,
  MatterFabricErrorCodes,
  MatterTransformErrorCodes,
} from "./utils/constants";
export { ESPRMNeoMatterValidationError } from "./utils/error/ESPRMNeoMatterValidationError";
export { ESPRMNeoMatterFabricError } from "./utils/error/ESPRMNeoMatterFabricError";
export { ESPRMNeoMatterCommissioningError } from "./utils/error/ESPRMNeoMatterCommissioningError";

// ─── Prototype augmentations ─────────────────────────────────────────────────
//
// Side-effect only, and load-order matters: the methods must be installed
// before any consumer calls them.
import "./methods/export";

// RainMaker Neo <-> Matter mapping: runtime JSON interpreter and value transforms
export * from "./mapping";
export {
  isDerivedNodeConfig,
  compileDerivedNodeModel,
} from "./services/ESPRMNeoMatterHelpers/DerivedNodeModel";
