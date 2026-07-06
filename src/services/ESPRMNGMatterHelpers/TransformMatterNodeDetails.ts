/*
 * SPDX-FileCopyrightText: 2026 Espressif Systems (Shanghai) CO LTD
 *
 * SPDX-License-Identifier: Apache-2.0
 */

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
} from "./TransformMatterNodeDetails/nodeCapabilities";
export { createMinimalRmngNode } from "./TransformMatterNodeDetails/createMinimalRmngNode";
export {
  buildMatterNodeFromGroupContext,
  resolveMatterBuildContext,
} from "./TransformMatterNodeDetails/buildMatterNodeFromGroupContext";
export {
  transformGroupNodes,
  transformGroupNodeDetails,
  buildMatterStubsFromNodeDetails,
  type TransformGroupNodesOptions,
  type TransformGroupNodesSource,
} from "./TransformMatterNodeDetails/TransformGroupNodes";
export {
  transformMatterNodeDevices,
  buildESPRMNGMatterNodeDevice,
  buildESPRMNGMatterNodeDevices,
} from "./TransformMatterNodeDetails/TransformDevice";
export {
  transformMatterNodeServices,
  buildESPRMNGMatterNodeService,
  buildESPRMNGMatterNodeServices,
} from "./TransformMatterNodeDetails/TransformService";
export { clustersToDeviceParams } from "./TransformMatterNodeDetails/TransformDeviceParam";
export { clustersToServiceParams } from "./TransformMatterNodeDetails/TransformServiceParam";
export { buildClusterParams } from "./TransformMatterNodeDetails/buildClusterParams";
export { buildNodeConfig, mapMatterNodeData } from "./TransformMatterNodeDetails/ProcessMatter";
export type { ESPRMNGMatterNodeConfigShape } from "./TransformMatterNodeDetails/ProcessMatter";
export { mapRmngNodeData, toRmngNode } from "./TransformMatterNodeDetails/ProcessRmng";
export type { MatterNodeApiDetails } from "./TransformMatterNodeDetails/ProcessRmng";
export {
  buildCdfPayloadFromMatterMetadata,
  hasRegistryStyleEndpoints,
} from "./TransformMatterNodeDetails/mapMatterMetadataToCdf";
